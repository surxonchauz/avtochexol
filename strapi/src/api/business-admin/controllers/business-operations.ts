import { createHash } from 'node:crypto';
import type { Core } from '@strapi/strapi';
import type { Knex } from 'knex';
import { writeBusinessAuditLog } from '../../integrations/services/business-audit';
import { assertBusinessPeriodOpen } from '../../integrations/services/business-period';
import { reverseOrderMaterialMovements } from './business-inventory';

type Actor = {
  id: number;
  role: 'admin' | 'operator';
};

type Context = {
  request: {
    body?: unknown;
    headers: Record<string, string | string[] | undefined>;
    query: Record<string, unknown>;
    params: Record<string, string>;
  };
  state: Record<string, unknown>;
  status: number;
  body: unknown;
};

type CustomerInput = {
  name: string;
  phone: string;
  address: string | null;
  notes: string | null;
};

type OrderItemInput = {
  serviceId: number;
  quantityMilli: bigint;
  unit: string;
  unitPrice: string;
  discount: string;
  directLaborCost: string;
  otherDirectCost: string;
  netAmount: bigint;
};

type BusinessError = Error & { status: number };
type QueryResult<T> = { rows: T[] };
const MAX_AMOUNT = 99999999999999999999n;

function fail(status: number, message: string): never {
  throw Object.assign(new Error(message), { status });
}

function actorFrom(ctx: Context): Actor {
  const actor = ctx.state.businessAdmin as Actor | undefined;
  if (!actor || !Number.isSafeInteger(actor.id)) {
    fail(401, 'Tizimga qayta kiring.');
  }
  return actor;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function text(value: unknown, label: string, maximum: number, required = false) {
  if (value === undefined || value === null) {
    if (required) fail(400, `${label} kiritilishi shart.`);
    return null;
  }
  if (typeof value !== 'string') fail(400, `${label} matn bo‘lishi kerak.`);
  const normalized = value.trim();
  if (required && !normalized) fail(400, `${label} kiritilishi shart.`);
  if (normalized.length > maximum) fail(400, `${label} ${maximum} belgidan oshmasin.`);
  return normalized || null;
}

function positiveInteger(value: unknown, label: string): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) fail(400, `${label} noto‘g‘ri.`);
  return parsed;
}

function positiveBigInteger(value: unknown, label: string): string {
  const raw = typeof value === 'number' ? String(value) : value;
  if (typeof raw !== 'string' || !/^[1-9]\d{0,18}$/.test(raw) || BigInt(raw) > 9223372036854775807n) {
    fail(400, `${label} noto‘g‘ri.`);
  }
  return raw;
}

function amount(value: unknown, label: string, allowZero = true): string {
  const raw = typeof value === 'number' ? String(value) : value;
  if (typeof raw !== 'string' || !/^\d{1,20}$/.test(raw)) {
    fail(400, `${label} butun so‘mda, 0 yoki undan katta bo‘lishi kerak.`);
  }
  const parsed = BigInt(raw);
  if ((!allowZero && parsed === 0n) || parsed > MAX_AMOUNT) {
    fail(400, `${label} miqdori ruxsat etilgan chegaradan tashqarida.`);
  }
  return parsed.toString();
}

function quantityMilli(value: unknown): bigint {
  const raw = typeof value === 'number' ? String(value) : value;
  if (typeof raw !== 'string' || !/^(?:0|[1-9]\d{0,14})(?:\.\d{1,3})?$/.test(raw)) {
    fail(400, 'Miqdor 0 dan katta, ko‘pi bilan 3 kasr xonali bo‘lishi kerak.');
  }
  const [whole, fraction = ''] = raw.split('.');
  const parsed = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'));
  if (parsed <= 0n) fail(400, 'Miqdor 0 dan katta bo‘lishi kerak.');
  return parsed;
}

function pageValue(value: unknown, fallback: number, maximum: number) {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    fail(400, 'Sahifa yoki sahifadagi yozuvlar soni noto‘g‘ri.');
  }
  return parsed;
}

function responseError(ctx: Context, error: unknown) {
  const candidate = error as Partial<BusinessError>;
  const status = Number.isInteger(candidate?.status) ? candidate.status! : 500;
  if (status === 500) {
    console.error('Business operations request failed:', error);
  }
  ctx.status = status;
  ctx.body = {
    error: status === 500
      ? 'So‘rovni bajarib bo‘lmadi. Keyinroq qayta urinib ko‘ring.'
      : candidate.message,
  };
}

function customerInput(value: unknown): CustomerInput {
  const input = record(value);
  if (!input) fail(400, 'Mijoz ma’lumotlari noto‘g‘ri.');
  const name = text(input.name, 'Mijoz ismi', 160, true)!;
  const phone = text(input.phone, 'Telefon raqami', 40, true)!;
  const normalizedPhone = phone.replace(/\D/g, '');
  if (normalizedPhone.length < 7 || normalizedPhone.length > 15) {
    fail(400, 'Telefon raqami 7–15 ta raqamdan iborat bo‘lishi kerak.');
  }
  return {
    name,
    phone,
    address: text(input.address, 'Manzil', 1000),
    notes: text(input.notes, 'Izoh', 5000),
  };
}

function parseOrderItems(value: unknown): OrderItemInput[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 30) {
    fail(400, 'Buyurtmada 1 dan 30 tagacha xizmat bo‘lishi kerak.');
  }
  return value.map((rawItem, index) => {
    const item = record(rawItem);
    if (!item) fail(400, `${index + 1}-xizmat ma’lumotlari noto‘g‘ri.`);
    const serviceId = positiveInteger(item.serviceId, `${index + 1}-xizmat`);
    const quantity = quantityMilli(item.quantity);
    const unitPrice = amount(item.unitPrice, 'Xizmat narxi');
    const gross = (BigInt(unitPrice) * quantity + 500n) / 1000n;
    if (gross > MAX_AMOUNT) fail(400, 'Xizmat jami belgilangan chegaradan oshib ketdi.');
    const discount = amount(item.discount ?? '0', 'Chegirma');
    if (BigInt(discount) > gross) fail(400, 'Chegirma xizmat narxidan oshmasin.');
    const directLaborCost = amount(item.directLaborCost ?? '0', 'Mehnat xarajati');
    const otherDirectCost = amount(item.otherDirectCost ?? '0', 'Boshqa bevosita xarajat');
    return {
      serviceId,
      quantityMilli: quantity,
      unit: text(item.unit, 'O‘lchov birligi', 32, true)!,
      unitPrice,
      discount,
      directLaborCost,
      otherDirectCost,
      netAmount: gross - BigInt(discount),
    };
  });
}

async function loadPublishedServices(strapi: Core.Strapi) {
  return strapi.db.query('api::service.service').findMany({
    where: { publishedAt: { $notNull: true } },
    select: ['id', 'name', 'slug', 'description', 'sortOrder'],
    orderBy: { sortOrder: 'asc', name: 'asc' },
  });
}

function formatQuantity(quantityMilli: bigint) {
  const whole = quantityMilli / 1000n;
  const fraction = String(quantityMilli % 1000n).padStart(3, '0');
  return `${whole}.${fraction}`;
}

export default ({ strapi }: { strapi: Core.Strapi }) => ({
  async services(ctx: Context) {
    try {
      const services = await loadPublishedServices(strapi);
      ctx.body = { data: services };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async customers(ctx: Context) {
    try {
      const page = pageValue(ctx.request.query.page, 1, 1000000);
      const pageSize = pageValue(ctx.request.query.pageSize, 25, 100);
      const search = text(ctx.request.query.search, 'Qidiruv', 100) ?? '';
      const query = strapi.db.connection('business_customers')
        .where({ is_active: true })
        .modify((builder: Knex.QueryBuilder) => {
          if (search) {
            builder.whereRaw(
              'position(lower(?) in lower(name)) > 0 OR position(lower(?) in lower(phone_normalized)) > 0',
              [search, search.replace(/\D/g, '') || search],
            );
          }
        });
      const [data, countResult] = await Promise.all([
        query.clone()
          .select('id', 'name', 'phone', 'address', 'notes', 'created_at')
          .orderBy('created_at', 'desc')
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        query.clone().count<{ count: string }[]>({ count: '*' }).first(),
      ]);
      ctx.body = {
        data,
        meta: { page, pageSize, total: Number(countResult?.count ?? 0) },
      };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async createCustomer(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      const customer = customerInput(ctx.request.body);
      const inserted = await strapi.db.connection.transaction(async (trx) => {
        const [created] = await trx('business_customers')
          .insert({
            ...customer,
            phone_normalized: customer.phone.replace(/\D/g, ''),
          })
          .returning(['id', 'name', 'phone', 'address', 'notes', 'created_at']);
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id,
          actorRole: actor.role,
          action: 'customer.created',
          entityType: 'customer',
          entityId: String(created.id),
          afterData: {
            name: customer.name,
            phone: customer.phone,
            address: customer.address,
          },
        });
        return created;
      });
      ctx.status = 201;
      ctx.body = { data: inserted };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async updateCustomer(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      const customerId = positiveBigInteger(ctx.request.params.id, 'Mijoz');
      const customer = customerInput(ctx.request.body);
      const updated = await strapi.db.connection.transaction(async (trx) => {
        const before = await trx('business_customers')
          .where({ id: customerId, is_active: true })
          .forUpdate()
          .first('id', 'name', 'phone', 'address', 'notes');
        if (!before) fail(404, 'Mijoz topilmadi yoki faol emas.');
        const [after] = await trx('business_customers')
          .where({ id: customerId })
          .update({
            ...customer,
            phone_normalized: customer.phone.replace(/\D/g, ''),
            updated_at: new Date(),
          })
          .returning(['id', 'name', 'phone', 'address', 'notes', 'updated_at']);
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id,
          actorRole: actor.role,
          action: 'customer.updated',
          entityType: 'customer',
          entityId: customerId,
          beforeData: {
            name: before.name,
            phone: before.phone,
            address: before.address,
          },
          afterData: {
            name: customer.name,
            phone: customer.phone,
            address: customer.address,
          },
        });
        return after;
      });
      ctx.body = { data: updated };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async orders(ctx: Context) {
    try {
      const page = pageValue(ctx.request.query.page, 1, 1000000);
      const pageSize = pageValue(ctx.request.query.pageSize, 25, 100);
      const query = strapi.db.connection('business_orders as o')
        .join('business_customers as c', 'c.id', 'o.customer_id');
      const [data, countResult] = await Promise.all([
        query.clone()
          .select(
            'o.id',
            'o.order_no',
            'o.order_date',
            'o.status',
            'o.gross_total_uzs',
            'o.discount_uzs',
            'o.net_total_uzs',
            'c.name as customer_name',
            'c.phone as customer_phone',
          )
          .orderBy('o.order_date', 'desc')
          .orderBy('o.id', 'desc')
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        query.clone().count<{ count: string }[]>({ count: 'o.id' }).first(),
      ]);
      ctx.body = {
        data,
        meta: { page, pageSize, total: Number(countResult?.count ?? 0) },
      };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async createOrder(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      const input = record(ctx.request.body);
      if (!input) fail(400, 'Buyurtma ma’lumotlari noto‘g‘ri.');
      const customerId = positiveBigInteger(input.customerId, 'Mijoz');
      const items = parseOrderItems(input.items);
      const notes = text(input.notes, 'Izoh', 5000);
      const orderDate = input.orderDate === undefined ? new Date() : new Date(String(input.orderDate));
      if (!Number.isFinite(orderDate.getTime())) fail(400, 'Buyurtma sanasi noto‘g‘ri.');
      const grossTotal = items.reduce(
        (sum, item) => sum + (BigInt(item.unitPrice) * item.quantityMilli + 500n) / 1000n,
        0n,
      );
      const discountTotal = items.reduce((sum, item) => sum + BigInt(item.discount), 0n);
      const netTotal = grossTotal - discountTotal;
      if (grossTotal > MAX_AMOUNT || discountTotal > MAX_AMOUNT) {
        fail(400, 'Buyurtma jami belgilangan chegaradan oshib ketdi.');
      }
      const idempotencyKey = ctx.request.headers['idempotency-key'];
      if (
        typeof idempotencyKey !== 'string' ||
        idempotencyKey.length < 8 ||
        idempotencyKey.length > 128 ||
        !/^[A-Za-z0-9._:-]+$/.test(idempotencyKey)
      ) {
        fail(400, 'Buyurtmani takroriy yuborishdan himoya qilish kaliti mavjud emas.');
      }

      const availableServices = await loadPublishedServices(strapi);
      const serviceById = new Map(
        availableServices.map((service) => [Number(service.id), service]),
      );
      for (const item of items) {
        if (!serviceById.has(item.serviceId)) {
          fail(400, 'Xizmatlardan biri topilmadi yoki saytda nashr qilinmagan.');
        }
      }

      const requestHash = createHash('sha256')
        .update(JSON.stringify(input))
        .digest();
      const result = await strapi.db.connection.transaction(async (trx) => {
        const customer = await trx('business_customers')
          .where({ id: customerId, is_active: true })
          .first('id');
        if (!customer) fail(400, 'Mijoz topilmadi yoki faol emas.');

        await trx('business_idempotency_keys')
          .insert({
            actor_admin_id: actor.id,
            scope: 'create-order',
            key: idempotencyKey,
            request_hash: requestHash,
          })
          .onConflict(['actor_admin_id', 'scope', 'key'])
          .ignore();
        const idempotency = await trx('business_idempotency_keys')
          .where({ actor_admin_id: actor.id, scope: 'create-order', key: idempotencyKey })
          .first('id', 'request_hash', 'resource_id');
        if (!idempotency || !Buffer.from(idempotency.request_hash).equals(requestHash)) {
          fail(409, 'Bu yuborish kaliti boshqa buyurtmada ishlatilgan. Sahifani yangilang.');
        }
        if (idempotency.resource_id) {
          const existingOrder = await trx('business_orders')
            .where({ id: idempotency.resource_id })
            .first('order_no');
          if (!existingOrder) fail(409, 'Takroriy buyurtma yozuvi topilmadi.');
          return {
            id: String(idempotency.resource_id),
            replayed: true,
            orderNo: String(existingOrder.order_no),
          };
        }
        await assertBusinessPeriodOpen(trx, orderDate);

        const year = Number(new Intl.DateTimeFormat('en', {
          year: 'numeric',
          timeZone: 'Asia/Tashkent',
        }).format(orderDate));
        const counterResult = await trx.raw(
          `INSERT INTO business_order_counters (year, last_number)
           VALUES (?, 1)
           ON CONFLICT (year) DO UPDATE
           SET last_number = business_order_counters.last_number + 1, updated_at = now()
           RETURNING last_number`,
          [year],
        ) as QueryResult<{ last_number: string }>;
        const orderNo = `BC-${year}-${counterResult.rows[0].last_number.padStart(6, '0')}`;
        const [order] = await trx('business_orders')
          .insert({
            order_no: orderNo,
            customer_id: customerId,
            order_date: orderDate,
            status: 'new',
            notes,
            gross_total_uzs: grossTotal.toString(),
            discount_uzs: discountTotal.toString(),
            net_total_uzs: netTotal.toString(),
            created_by_admin_id: actor.id,
            updated_by_admin_id: actor.id,
          })
          .returning(['id']);
        await trx('business_order_items').insert(items.map((item) => ({
          order_id: order.id,
          service_id: item.serviceId,
          service_name_snapshot: String(serviceById.get(item.serviceId)?.name ?? ''),
          quantity: formatQuantity(item.quantityMilli),
          unit: item.unit,
          unit_price_uzs: item.unitPrice,
          discount_uzs: item.discount,
          net_amount_uzs: item.netAmount.toString(),
          direct_labor_cost_uzs: item.directLaborCost,
          other_direct_cost_uzs: item.otherDirectCost,
        })));
        await trx('business_idempotency_keys')
          .where({ id: idempotency.id })
          .update({ resource_type: 'business_order', resource_id: order.id });
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id,
          actorRole: actor.role,
          action: 'order.created',
          entityType: 'order',
          entityId: String(order.id),
          afterData: {
            orderNo,
            customerId,
            status: 'new',
            grossTotalUzs: grossTotal.toString(),
            discountUzs: discountTotal.toString(),
            netTotalUzs: netTotal.toString(),
            itemCount: items.length,
          },
        });
        return { id: String(order.id), orderNo, replayed: false };
      });
      ctx.status = result.replayed ? 200 : 201;
      ctx.body = { data: result };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async updateOrderStatus(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      const orderId = positiveBigInteger(ctx.request.params.id, 'Buyurtma');
      const input = record(ctx.request.body);
      const nextStatus = input?.status;
      const allowedStatuses = ['new', 'in_progress', 'ready', 'delivered', 'cancelled'];
      if (typeof nextStatus !== 'string' || !allowedStatuses.includes(nextStatus)) {
        fail(400, 'Buyurtma holati noto‘g‘ri.');
      }
      await strapi.db.connection.transaction(async (trx) => {
        const order = await trx('business_orders').where({ id: orderId }).forUpdate().first();
        if (!order) fail(404, 'Buyurtma topilmadi.');
        const transitions: Record<string, string[]> = {
          new: ['in_progress', 'cancelled'],
          in_progress: ['ready', 'cancelled'],
          ready: ['delivered', 'cancelled'],
          delivered: [],
          cancelled: [],
        };
        if (!transitions[order.status]?.includes(nextStatus)) {
          fail(409, 'Buyurtmani bu holatga o‘tkazish mumkin emas.');
        }
        await assertBusinessPeriodOpen(trx, new Date());
        if (nextStatus === 'cancelled') {
          const paymentTotals = await trx('business_payment_allocations as a')
            .join('business_payments as p', 'p.id', 'a.payment_id')
            .where('a.order_id', orderId)
            .whereIn('p.payment_type', ['customer_receipt', 'refund'])
            .sum({
              received: trx.raw('CASE WHEN p.payment_type = ? THEN a.amount_uzs ELSE 0 END', ['customer_receipt']),
              refunded: trx.raw('CASE WHEN p.payment_type = ? THEN a.amount_uzs ELSE 0 END', ['refund']),
            })
            .first();
          if (BigInt(String(paymentTotals?.received ?? 0)) > BigInt(String(paymentTotals?.refunded ?? 0))) {
            fail(409, 'Avval mijozga olingan to‘lovni to‘liq qaytaring, keyin buyurtmani bekor qiling.');
          }
          await reverseOrderMaterialMovements(trx, String(orderId), actor.id);
        }
        const now = new Date();
        await trx('business_orders').where({ id: orderId }).update({
          status: nextStatus,
          delivered_at: nextStatus === 'delivered' ? now : order.delivered_at,
          cancelled_at: nextStatus === 'cancelled' ? now : order.cancelled_at,
          updated_by_admin_id: actor.id,
          updated_at: now,
        });
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id,
          actorRole: actor.role,
          action: 'order.status_changed',
          entityType: 'order',
          entityId: String(orderId),
          beforeData: { status: order.status },
          afterData: { status: nextStatus },
        });
      });
      ctx.body = { data: { id: String(orderId), status: nextStatus } };
    } catch (error) {
      responseError(ctx, error);
    }
  },
});
