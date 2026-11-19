import { createHash } from 'node:crypto';
import type { Core } from '@strapi/strapi';
import type { Knex } from 'knex';
import { writeBusinessAuditLog } from '../../integrations/services/business-audit';
import { assertBusinessPeriodOpen } from '../../integrations/services/business-period';

type Actor = { id: number; role: 'admin' | 'operator' };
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
type InventoryError = Error & { status: number };
type QueryResult<T> = { rows: T[] };

const COST_SCALE = 100000000n;
const MAX_SCALED_UNIT_COST = 99999999999999999999n;
const MAX_AMOUNT = 99999999999999999999n;

function fail(status: number, message: string): never {
  throw Object.assign(new Error(message), { status });
}

function actorFrom(ctx: Context): Actor {
  const actor = ctx.state.businessAdmin as Actor | undefined;
  if (!actor || !Number.isSafeInteger(actor.id)) fail(401, 'Tizimga qayta kiring.');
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

function id(value: unknown, label: string) {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) {
    fail(400, `${label} identifikatori noto‘g‘ri.`);
  }
  const raw = typeof value === 'number' ? String(value) : value;
  if (typeof raw !== 'string' || !/^[1-9]\d{0,18}$/.test(raw) || BigInt(raw) > 9223372036854775807n) {
    fail(400, `${label} noto‘g‘ri.`);
  }
  return raw;
}

function amount(value: unknown, label: string, allowZero = true) {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) {
    fail(400, `${label} xavfsiz butun son bo‘lishi kerak.`);
  }
  const raw = typeof value === 'number' ? String(value) : value;
  if (typeof raw !== 'string' || !/^\d{1,20}$/.test(raw)) {
    fail(400, `${label} butun so‘mda kiritilishi kerak.`);
  }
  const parsed = BigInt(raw);
  if ((!allowZero && parsed === 0n) || parsed > MAX_AMOUNT) {
    fail(400, `${label} ruxsat etilgan chegaradan tashqarida.`);
  }
  return parsed;
}

function quantityMilli(value: unknown, allowZero = false) {
  if (typeof value === 'number' && !Number.isSafeInteger(Math.round(value * 1000))) {
    fail(400, 'Miqdor xavfsiz raqam bo‘lishi kerak.');
  }
  const raw = typeof value === 'number' ? String(value) : value;
  if (typeof raw !== 'string' || !/^(?:0|[1-9]\d{0,14})(?:\.\d{1,3})?$/.test(raw)) {
    fail(400, 'Miqdor 0 dan katta, ko‘pi bilan 3 kasr xonali bo‘lishi kerak.');
  }
  const [whole, fraction = ''] = raw.split('.');
  const parsed = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'));
  if (parsed < 0n || (!allowZero && parsed === 0n)) {
    fail(400, 'Miqdor 0 dan katta bo‘lishi kerak.');
  }
  return parsed;
}

function roundDiv(numerator: bigint, denominator: bigint) {
  return (numerator + denominator / 2n) / denominator;
}

function decimalScaled8(value: unknown) {
  const raw = typeof value === 'string' ? value : String(value ?? '0');
  if (!/^\d{1,12}(?:\.\d{1,8})?$/.test(raw)) fail(400, 'O‘rtacha tannarx noto‘g‘ri.');
  const [whole, fraction = ''] = raw.split('.');
  return BigInt(whole) * COST_SCALE + BigInt(fraction.padEnd(8, '0'));
}

function formatScaled8(value: bigint) {
  const whole = value / COST_SCALE;
  const fraction = String(value % COST_SCALE).padStart(8, '0');
  return `${whole}.${fraction}`;
}

function formatQuantity(value: bigint) {
  return `${value / 1000n}.${String(value % 1000n).padStart(3, '0')}`;
}

function pageValue(value: unknown, fallback: number, max: number) {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) fail(400, 'Sahifa parametri noto‘g‘ri.');
  return parsed;
}

function dateValue(value: unknown, label: string, optional = false): Date | null {
  if ((value === undefined || value === null || value === '') && optional) return null;
  const raw = value === undefined || value === '' ? null : String(value);
  const dateInput = raw && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(raw)
    ? `${raw}+05:00`
    : raw;
  const date = dateInput === null ? new Date() : new Date(dateInput);
  if (!Number.isFinite(date.getTime())) fail(400, `${label} noto‘g‘ri.`);
  return date;
}

function idempotencyKey(ctx: Context) {
  const value = ctx.request.headers['idempotency-key'];
  if (
    typeof value !== 'string' ||
    value.length < 8 ||
    value.length > 128 ||
    !/^[A-Za-z0-9._:-]+$/.test(value)
  ) fail(400, 'Takroriy yuborishdan himoya qilish kaliti mavjud emas.');
  return value;
}

function responseError(ctx: Context, error: unknown) {
  const candidate = error as Partial<InventoryError>;
  const databaseError = error as { code?: string };
  const status = databaseError?.code === '23505'
    ? 409
    : Number.isInteger(candidate?.status)
      ? candidate.status!
      : 500;
  if (status === 500) console.error('Business inventory request failed:', error);
  ctx.status = status;
  ctx.body = {
    error: status === 500
      ? 'Ombor so‘rovini bajarib bo‘lmadi. Keyinroq qayta urinib ko‘ring.'
      : status === 409
        ? 'Bunday nom yoki kod avval qo‘shilgan.'
        : candidate.message,
  };
}

function requestHash(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest();
}

async function beginIdempotent(
  trx: Knex.Transaction,
  actorId: number,
  scope: string,
  key: string,
  hash: Buffer,
) {
  await trx('business_idempotency_keys')
    .insert({
      actor_admin_id: actorId,
      scope,
      key,
      request_hash: hash,
    })
    .onConflict(['actor_admin_id', 'scope', 'key'])
    .ignore();
  const entry = await trx('business_idempotency_keys')
    .where({ actor_admin_id: actorId, scope, key })
    .forUpdate()
    .first('id', 'request_hash', 'resource_id');
  if (!entry || !Buffer.from(entry.request_hash).equals(hash)) {
    fail(409, 'Yuborish kaliti boshqa ma’lumot bilan ishlatilgan.');
  }
  return entry;
}

async function addStock(
  trx: Knex.Transaction,
  input: {
    materialId: string;
    quantityMilli: bigint;
    direction: 1 | -1;
    occurredAt: Date;
    movementType: string;
    actorId: number;
    unitCostScaled?: bigint;
    totalCostUzs?: bigint;
    purchaseItemId?: string;
    orderMaterialId?: string;
    reversalOfId?: string;
    reason?: string | null;
  },
) {
  const material = await trx('business_materials')
    .where({ id: input.materialId, is_active: true })
    .forUpdate()
    .first('id', 'name', 'unit', 'quantity_on_hand', 'weighted_average_unit_cost_uzs');
  if (!material) fail(400, 'Material topilmadi yoki faol emas.');

  const currentQuantity = quantityMilli(material.quantity_on_hand, true);
  const currentCost = decimalScaled8(material.weighted_average_unit_cost_uzs);
  let unitCost = input.unitCostScaled ?? currentCost;
  let totalCost = input.totalCostUzs ?? roundDiv(
    input.quantityMilli * unitCost,
    1000n * COST_SCALE,
  );
  if (input.direction === -1 && input.quantityMilli > currentQuantity) {
    fail(409, `“${material.name}” materiali omborda yetarli emas. Mavjud: ${formatQuantity(currentQuantity)} ${material.unit}.`);
  }

  if (input.direction === -1) {
    unitCost = currentCost;
    totalCost = roundDiv(input.quantityMilli * currentCost, 1000n * COST_SCALE);
  }
  if (unitCost > MAX_SCALED_UNIT_COST) fail(400, 'Birlik tannarxi ruxsat etilgan chegaradan oshdi.');
  if (totalCost > MAX_AMOUNT) fail(400, 'Harakat tannarxi ruxsat etilgan chegaradan oshdi.');

  const nextQuantity = currentQuantity + BigInt(input.direction) * input.quantityMilli;
  let nextAverage = currentCost;
  if (input.direction === 1) {
    const currentValueScaled = currentQuantity * currentCost;
    const incomingValueScaled = totalCost * 1000n * COST_SCALE;
    nextAverage = nextQuantity === 0n
      ? 0n
      : roundDiv(currentValueScaled + incomingValueScaled, nextQuantity);
    unitCost = roundDiv(totalCost * 1000n * COST_SCALE, input.quantityMilli);
  } else if (nextQuantity === 0n) {
    nextAverage = 0n;
  }
  if (nextAverage > MAX_SCALED_UNIT_COST) {
    fail(400, 'Hisoblangan o‘rtacha tannarx ruxsat etilgan chegaradan oshdi.');
  }

  const [movement] = await trx('business_inventory_movements')
    .insert({
      material_id: input.materialId,
      movement_type: input.movementType,
      quantity: formatQuantity(input.quantityMilli),
      direction: input.direction,
      unit_cost_uzs: formatScaled8(unitCost),
      total_cost_uzs: totalCost.toString(),
      occurred_at: input.occurredAt,
      purchase_item_id: input.purchaseItemId ?? null,
      order_material_id: input.orderMaterialId ?? null,
      reversal_of_id: input.reversalOfId ?? null,
      reason: input.reason ?? null,
      created_by_admin_id: input.actorId,
    })
    .returning(['id']);
  await trx('business_materials').where({ id: input.materialId }).update({
    quantity_on_hand: formatQuantity(nextQuantity),
    weighted_average_unit_cost_uzs: formatScaled8(nextAverage),
    updated_at: new Date(),
  });
  return { material, movementId: String(movement.id), unitCost, totalCost, nextQuantity };
}

export async function reverseOrderMaterialMovements(
  trx: Knex.Transaction,
  orderId: string,
  actorId: number,
) {
  const consumed = await trx('business_order_materials as om')
    .join('business_order_items as oi', 'oi.id', 'om.order_item_id')
    .join('business_inventory_movements as im', 'im.id', 'om.inventory_movement_id')
    .where('oi.order_id', orderId)
    .where('im.direction', -1)
    .select(
      'om.id as order_material_id',
      'om.material_id',
      'im.id as movement_id',
      'im.quantity',
      'im.unit_cost_uzs',
      'im.total_cost_uzs',
      'im.occurred_at',
    );
  const reversalIds: string[] = [];
  for (const movement of consumed) {
    const alreadyReversed = await trx('business_inventory_movements')
      .where({ reversal_of_id: movement.movement_id })
      .first('id');
    if (alreadyReversed) continue;
    const reversed = await addStock(trx, {
      materialId: String(movement.material_id),
      quantityMilli: quantityMilli(movement.quantity),
      direction: 1,
      occurredAt: new Date(),
      movementType: 'reversal',
      actorId,
      unitCostScaled: decimalScaled8(movement.unit_cost_uzs),
      totalCostUzs: BigInt(movement.total_cost_uzs),
      orderMaterialId: String(movement.order_material_id),
      reversalOfId: String(movement.movement_id),
      reason: `Buyurtma ${orderId} bekor qilindi`,
    });
    reversalIds.push(reversed.movementId);
  }
  return reversalIds;
}

export default ({ strapi }: { strapi: Core.Strapi }) => ({
  async categories(ctx: Context) {
    try {
      ctx.body = {
        data: await strapi.db.connection('business_material_categories')
          .where({ is_active: true })
          .select('id', 'name')
          .orderBy('name', 'asc'),
      };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async createCategory(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      const input = record(ctx.request.body);
      if (!input) fail(400, 'Material turi ma’lumotlari noto‘g‘ri.');
      const name = text(input.name, 'Kategoriya nomi', 120, true)!;
      const category = await strapi.db.connection.transaction(async (trx) => {
        const [created] = await trx('business_material_categories')
          .insert({ name })
          .returning(['id', 'name']);
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'material_category.created', entityType: 'material_category',
          entityId: String(created.id), afterData: { name },
        });
        return created;
      });
      ctx.status = 201;
      ctx.body = { data: category };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async materials(ctx: Context) {
    try {
      const page = pageValue(ctx.request.query.page, 1, 1000000);
      const pageSize = pageValue(ctx.request.query.pageSize, 50, 100);
      const query = strapi.db.connection('business_materials as m')
        .leftJoin('business_material_categories as c', 'c.id', 'm.category_id')
        .where('m.is_active', true);
      const [data, count] = await Promise.all([
        query.clone()
          .select(
            'm.id', 'm.sku', 'm.name', 'm.unit', 'm.quantity_on_hand',
            'm.weighted_average_unit_cost_uzs', 'm.minimum_quantity', 'm.notes',
            'c.id as category_id', 'c.name as category_name',
          )
          .orderBy('m.name', 'asc')
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        query.clone().count<{ count: string }[]>({ count: 'm.id' }).first(),
      ]);
      ctx.body = {
        data,
        meta: { page, pageSize, total: Number(count?.count ?? 0) },
      };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async createMaterial(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      const input = record(ctx.request.body);
      if (!input) fail(400, 'Material ma’lumotlari noto‘g‘ri.');
      const name = text(input.name, 'Material nomi', 160, true)!;
      const sku = text(input.sku, 'Material kodi', 64);
      const unit = text(input.unit, 'O‘lchov birligi', 32, true)!;
      const categoryId = input.categoryId ? id(input.categoryId, 'Kategoriya') : null;
      const minimum = input.minimumQuantity === undefined
        ? 0n
        : quantityMilliAllowZero(input.minimumQuantity);
      const notes = text(input.notes, 'Izoh', 2000);
      const material = await strapi.db.connection.transaction(async (trx) => {
        if (categoryId && !(await trx('business_material_categories').where({ id: categoryId, is_active: true }).first('id'))) {
          fail(400, 'Material kategoriyasi topilmadi yoki faol emas.');
        }
        const [created] = await trx('business_materials')
          .insert({
            sku,
            name,
            unit,
            category_id: categoryId,
            minimum_quantity: formatQuantity(minimum),
            quantity_on_hand: '0',
            weighted_average_unit_cost_uzs: '0',
            notes,
          })
          .returning(['id', 'sku', 'name', 'unit', 'category_id', 'quantity_on_hand', 'minimum_quantity']);
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'material.created', entityType: 'material',
          entityId: String(created.id),
          afterData: { sku, name, unit, categoryId, openingQuantity: '0' },
        });
        return created;
      });
      ctx.status = 201;
      ctx.body = { data: material };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async deleteMaterial(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      const materialId = id(ctx.request.params.id, 'Material');
      await strapi.db.connection.transaction(async (trx) => {
        const material = await trx('business_materials')
          .where({ id: materialId, is_active: true })
          .forUpdate()
          .first('id', 'name', 'quantity_on_hand');
        if (!material) fail(404, 'Material topilmadi.');
        if (quantityMilli(material.quantity_on_hand, true) !== 0n) {
          fail(409, 'Qoldig‘i bor materialni o‘chirib bo‘lmaydi.');
        }
        const movement = await trx('business_inventory_movements').where({ material_id: materialId }).first('id');
        const purchase = await trx('business_purchase_items').where({ material_id: materialId }).first('id');
        const consumption = await trx('business_order_materials').where({ material_id: materialId }).first('id');
        if (movement || purchase || consumption) {
          fail(409, 'Tarixiy ombor yozuvi bor materialni o‘chirib bo‘lmaydi.');
        }
        await trx('business_materials').where({ id: materialId }).delete();
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'material.deleted', entityType: 'material',
          entityId: materialId, beforeData: { name: material.name },
        });
      });
      ctx.body = { data: { id: materialId, deleted: true } };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async deleteCategory(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      const categoryId = id(ctx.request.params.id, 'Kategoriya');
      await strapi.db.connection.transaction(async (trx) => {
        const category = await trx('business_material_categories')
          .where({ id: categoryId, is_active: true })
          .forUpdate()
          .first('id', 'name');
        if (!category) fail(404, 'Kategoriya topilmadi.');
        if (await trx('business_materials').where({ category_id: categoryId }).first('id')) {
          fail(409, 'Avval shu kategoriyadagi materiallarni o‘chiring yoki boshqa kategoriya tanlang.');
        }
        await trx('business_material_categories').where({ id: categoryId }).delete();
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'material_category.deleted', entityType: 'material_category',
          entityId: categoryId, beforeData: { name: category.name },
        });
      });
      ctx.body = { data: { id: categoryId, deleted: true } };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async suppliers(ctx: Context) {
    try {
      ctx.body = {
        data: await strapi.db.connection('business_suppliers')
          .where({ is_active: true })
          .select('id', 'name', 'phone')
          .orderBy('name', 'asc'),
      };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async createSupplier(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      const input = record(ctx.request.body);
      if (!input) fail(400, 'Yetkazib beruvchi ma’lumotlari noto‘g‘ri.');
      const supplier = {
        name: text(input.name, 'Yetkazib beruvchi nomi', 160, true)!,
        phone: text(input.phone, 'Telefon raqami', 40),
        contact_details: text(input.contactDetails, 'Aloqa ma’lumoti', 1000),
        notes: text(input.notes, 'Izoh', 2000),
      };
      const created = await strapi.db.connection.transaction(async (trx) => {
        const [row] = await trx('business_suppliers')
          .insert(supplier)
          .returning(['id', 'name', 'phone']);
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'supplier.created', entityType: 'supplier',
          entityId: String(row.id), afterData: supplier,
        });
        return row;
      });
      ctx.status = 201;
      ctx.body = { data: created };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async purchases(ctx: Context) {
    try {
      const page = pageValue(ctx.request.query.page, 1, 1000000);
      const pageSize = pageValue(ctx.request.query.pageSize, 50, 100);
      const query = strapi.db.connection('business_purchases as p')
        .join('business_suppliers as s', 's.id', 'p.supplier_id');
      const [data, count] = await Promise.all([
        query.clone()
          .select('p.id', 'p.purchase_no', 'p.purchase_date', 'p.status', 'p.subtotal_uzs', 'p.landed_cost_uzs', 'p.total_uzs', 's.name as supplier_name')
          .orderBy('p.purchase_date', 'desc')
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        query.clone().count<{ count: string }[]>({ count: 'p.id' }).first(),
      ]);
      ctx.body = { data, meta: { page, pageSize, total: Number(count?.count ?? 0) } };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async receivePurchase(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      const input = record(ctx.request.body);
      if (!input || !Array.isArray(input.items) || input.items.length < 1 || input.items.length > 50) {
        fail(400, 'Xaridda 1 dan 50 tagacha material bo‘lishi kerak.');
      }
      const supplierId = id(input.supplierId, 'Yetkazib beruvchi');
      const purchaseDate = dateValue(input.purchaseDate, 'Xarid sanasi')!;
      const dueDate = input.dueDate ? dateValue(input.dueDate, 'To‘lov muddati') : null;
      const landedCost = amount(input.landedCost ?? '0', 'Yetkazish xarajati');
      const notes = text(input.notes, 'Izoh', 3000);
      const items = input.items.map((raw, index) => {
        const item = record(raw);
        if (!item) fail(400, `${index + 1}-material ma’lumoti noto‘g‘ri.`);
        const materialId = id(item.materialId, 'Material');
        const quantity = quantityMilli(item.quantity);
        const unitCost = amount(item.unitCost, 'Birlik tannarxi');
        if (unitCost > 999999999999n) fail(400, 'Birlik tannarxi 999 999 999 999 so‘mdan oshmasin.');
        const lineTotal = roundDiv(quantity * unitCost, 1000n);
        return { materialId, quantity, unitCost, lineTotal };
      });
      const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0n);
      if (subtotal > MAX_AMOUNT || landedCost > MAX_AMOUNT - subtotal) fail(400, 'Xarid jami ruxsat etilgan chegaradan oshdi.');
      if (landedCost > 0n && subtotal === 0n) fail(400, 'Yetkazish xarajatini narxi nol bo‘lgan xaridga taqsimlab bo‘lmaydi.');
      const key = idempotencyKey(ctx);
      const hash = requestHash(input);
      const result = await strapi.db.connection.transaction(async (trx) => {
        if (!(await trx('business_suppliers').where({ id: supplierId, is_active: true }).first('id'))) {
          fail(400, 'Yetkazib beruvchi topilmadi yoki faol emas.');
        }
        const idem = await beginIdempotent(trx, actor.id, 'receive-purchase', key, hash);
        if (idem.resource_id) {
          const existing = await trx('business_purchases').where({ id: idem.resource_id }).first('purchase_no');
          if (!existing) fail(409, 'Takroriy xarid yozuvi topilmadi.');
          return { id: String(idem.resource_id), purchaseNo: String(existing.purchase_no), replayed: true };
        }
        await assertBusinessPeriodOpen(trx, purchaseDate);

        const year = Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Tashkent' }).format(purchaseDate));
        const counter = await trx.raw(
          `INSERT INTO business_order_counters (year, last_number) VALUES (?, 1)
           ON CONFLICT (year) DO UPDATE SET last_number = business_order_counters.last_number + 1, updated_at = now()
           RETURNING last_number`,
          [year],
        ) as QueryResult<{ last_number: string }>;
        const purchaseNo = `PUR-${year}-${counter.rows[0].last_number.padStart(6, '0')}`;
        const [purchase] = await trx('business_purchases')
          .insert({
            purchase_no: purchaseNo,
            supplier_id: supplierId,
            purchase_date: purchaseDate,
            due_date: dueDate,
            status: 'posted',
            subtotal_uzs: subtotal.toString(),
            landed_cost_uzs: landedCost.toString(),
            total_uzs: (subtotal + landedCost).toString(),
            notes,
            created_by_admin_id: actor.id,
            posted_at: new Date(),
          })
          .returning(['id']);

        const allocations = allocateLandedCost(items.map((item) => item.lineTotal), landedCost, subtotal);
        const purchaseItemIds: string[] = [];
        for (const [index, item] of items.entries()) {
          const material = await trx('business_materials')
            .where({ id: item.materialId, is_active: true })
            .first('id', 'unit');
          if (!material) fail(400, 'Xariddagi material topilmadi yoki faol emas.');
          const allocated = allocations[index];
          const totalLine = item.lineTotal + allocated;
          const landedUnitScaled = roundDiv(totalLine * 1000n * COST_SCALE, item.quantity);
          const [purchaseItem] = await trx('business_purchase_items')
            .insert({
              purchase_id: purchase.id,
              material_id: item.materialId,
              quantity: formatQuantity(item.quantity),
              unit_cost_uzs: item.unitCost.toString(),
              allocated_landed_cost_uzs: allocated.toString(),
              line_total_uzs: totalLine.toString(),
            })
            .returning(['id']);
          purchaseItemIds.push(String(purchaseItem.id));
          await addStock(trx, {
            materialId: item.materialId,
            quantityMilli: item.quantity,
            direction: 1,
            occurredAt: purchaseDate,
            movementType: 'purchase_receipt',
            actorId: actor.id,
            unitCostScaled: landedUnitScaled,
            totalCostUzs: totalLine,
            purchaseItemId: String(purchaseItem.id),
          });
        }
        await trx('business_idempotency_keys').where({ id: idem.id }).update({
          resource_type: 'business_purchase',
          resource_id: purchase.id,
        });
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'purchase.received', entityType: 'purchase',
          entityId: String(purchase.id),
          afterData: {
            purchaseNo, supplierId, itemCount: items.length,
            subtotalUzs: subtotal.toString(), landedCostUzs: landedCost.toString(),
            totalUzs: (subtotal + landedCost).toString(), purchaseItemIds,
          },
        });
        return { id: String(purchase.id), purchaseNo, replayed: false };
      });
      ctx.status = result.replayed ? 200 : 201;
      ctx.body = { data: result };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async adjustStock(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      const input = record(ctx.request.body);
      if (!input) fail(400, 'Ombor tuzatishi ma’lumotlari noto‘g‘ri.');
      const materialId = id(input.materialId, 'Material');
      const quantity = quantityMilli(input.quantity);
      const reason = text(input.reason, 'Sabab', 500, true)!;
      const direction = input.direction;
      if (direction !== 'in' && direction !== 'out') fail(400, 'Kirim yoki chiqimni tanlang.');
      const occurredAt = dateValue(input.occurredAt, 'Sana')!;
      const unitCostScaled = direction === 'in'
        ? amount(input.unitCost, 'Birlik tannarxi') * COST_SCALE
        : undefined;
      const key = idempotencyKey(ctx);
      const hash = requestHash(input);
      const result = await strapi.db.connection.transaction(async (trx) => {
        const idem = await beginIdempotent(trx, actor.id, 'adjust-inventory', key, hash);
        if (idem.resource_id) {
          const movement = await trx('business_inventory_movements')
            .where({ id: idem.resource_id })
            .first('id', 'material_id', 'total_cost_uzs');
          if (!movement) fail(409, 'Takroriy ombor tuzatishi topilmadi.');
          const material = await trx('business_materials')
            .where({ id: movement.material_id })
            .first('quantity_on_hand');
          return {
            movementId: String(movement.id),
            materialId: String(movement.material_id),
            quantityOnHand: String(material?.quantity_on_hand ?? '0.000'),
            totalCostUzs: String(movement.total_cost_uzs),
            replayed: true,
          };
        }
        await assertBusinessPeriodOpen(trx, occurredAt);
        const movement = await addStock(trx, {
          materialId,
          quantityMilli: quantity,
          direction: direction === 'in' ? 1 : -1,
          occurredAt,
          movementType: direction === 'in' ? 'adjustment_in' : 'adjustment_out',
          actorId: actor.id,
          unitCostScaled,
          reason,
        });
        await trx('business_idempotency_keys').where({ id: idem.id }).update({
          resource_type: 'business_inventory_movement',
          resource_id: movement.movementId,
        });
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'inventory.adjusted', entityType: 'inventory_movement',
          entityId: movement.movementId,
          afterData: {
            materialId, direction, quantity: formatQuantity(quantity),
            totalCostUzs: movement.totalCost.toString(), reason,
          },
        });
        return {
          movementId: movement.movementId,
          materialId,
          quantityOnHand: formatQuantity(movement.nextQuantity),
          totalCostUzs: movement.totalCost.toString(),
          replayed: false,
        };
      });
      ctx.status = 201;
      ctx.body = {
        data: {
          ...result,
        },
      };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async orderMaterials(ctx: Context) {
    try {
      const orderId = id(ctx.request.params.id, 'Buyurtma');
      const order = await strapi.db.connection('business_orders').where({ id: orderId }).first('id', 'order_no', 'status');
      if (!order) fail(404, 'Buyurtma topilmadi.');
      const items = await strapi.db.connection('business_order_items')
        .where({ order_id: orderId })
        .select('id', 'service_name_snapshot', 'quantity', 'unit');
      const consumed = await strapi.db.connection('business_order_materials as om')
        .join('business_order_items as oi', 'oi.id', 'om.order_item_id')
        .join('business_materials as m', 'm.id', 'om.material_id')
        .where('oi.order_id', orderId)
        .select('om.id', 'om.order_item_id', 'om.material_id', 'm.name as material_name', 'om.quantity', 'om.unit', 'om.total_cost_uzs');
      ctx.body = { data: { order, items, consumed } };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async consumeOrderMaterials(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      const orderId = id(ctx.request.params.id, 'Buyurtma');
      const input = record(ctx.request.body);
      if (!input || !Array.isArray(input.items) || input.items.length < 1 || input.items.length > 50) {
        fail(400, 'Sarflash uchun 1 dan 50 tagacha material kiriting.');
      }
      const items = input.items.map((raw) => {
        const item = record(raw);
        if (!item) fail(400, 'Material sarfi ma’lumoti noto‘g‘ri.');
        return {
          orderItemId: id(item.orderItemId, 'Buyurtma xizmati'),
          materialId: id(item.materialId, 'Material'),
          quantity: quantityMilli(item.quantity),
        };
      }).sort((a, b) => a.materialId.localeCompare(b.materialId) || a.orderItemId.localeCompare(b.orderItemId));
      const key = idempotencyKey(ctx);
      const hash = requestHash({ orderId, input });
      const result = await strapi.db.connection.transaction(async (trx) => {
        const idem = await beginIdempotent(trx, actor.id, 'consume-order-materials', key, hash);
        if (idem.resource_id) {
          return { movementIds: [], replayed: true };
        }
        const order = await trx('business_orders').where({ id: orderId }).forUpdate().first('id', 'status', 'order_no');
        if (!order) fail(404, 'Buyurtma topilmadi.');
        if (['cancelled', 'delivered'].includes(order.status)) {
          fail(409, 'Bekor qilingan yoki topshirilgan buyurtmaga material sarflab bo‘lmaydi.');
        }
        await assertBusinessPeriodOpen(trx, new Date());
        const movementIds: string[] = [];
        for (const item of items) {
          const orderItem = await trx('business_order_items')
            .where({ id: item.orderItemId, order_id: orderId })
            .first('id');
          if (!orderItem) fail(400, 'Xizmat buyurtmaga tegishli emas.');
          const stock = await trx('business_materials').where({ id: item.materialId, is_active: true }).forUpdate()
            .first('id', 'name', 'unit', 'quantity_on_hand', 'weighted_average_unit_cost_uzs');
          if (!stock) fail(400, 'Material topilmadi yoki faol emas.');
          if (item.quantity > quantityMilli(stock.quantity_on_hand, true)) {
            fail(409, `“${stock.name}” materiali omborda yetarli emas.`);
          }
          const unitCost = decimalScaled8(stock.weighted_average_unit_cost_uzs);
          const totalCost = roundDiv(item.quantity * unitCost, 1000n * COST_SCALE);
          const movement = await addStock(trx, {
            materialId: item.materialId,
            quantityMilli: item.quantity,
            direction: -1,
            occurredAt: new Date(),
            movementType: 'order_consumption',
            actorId: actor.id,
          });
          await trx('business_order_materials').insert({
            order_item_id: item.orderItemId,
            material_id: item.materialId,
            quantity: formatQuantity(item.quantity),
            unit: stock.unit,
            unit_cost_uzs: formatScaled8(movement.unitCost),
            total_cost_uzs: movement.totalCost.toString(),
            inventory_movement_id: movement.movementId,
          });
          movementIds.push(movement.movementId);
        }
        await trx('business_idempotency_keys').where({ id: idem.id }).update({
          resource_type: 'business_order',
          resource_id: orderId,
        });
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'order.materials_consumed', entityType: 'order',
          entityId: orderId,
          afterData: { orderNo: order.order_no, movementIds },
        });
        return { movementIds, replayed: false };
      });
      ctx.status = result.replayed ? 200 : 201;
      ctx.body = { data: result };
    } catch (error) {
      responseError(ctx, error);
    }
  },
});

function quantityMilliAllowZero(value: unknown) {
  if (value === undefined || value === null || value === '') return 0n;
  const raw = typeof value === 'number' ? String(value) : value;
  if (typeof raw === 'string' && /^(?:0|[1-9]\d{0,14})(?:\.\d{1,3})?$/.test(raw)) {
    const [whole, fraction = ''] = raw.split('.');
    return BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'));
  }
  fail(400, 'Eng kam qoldiq noto‘g‘ri.');
}

function allocateLandedCost(lineTotals: bigint[], landed: bigint, subtotal: bigint) {
  if (landed === 0n) return lineTotals.map(() => 0n);
  if (subtotal === 0n) fail(400, 'Yetkazish xarajatini materiallarga taqsimlab bo‘lmaydi.');
  const allocated = lineTotals.map((line) => line * landed / subtotal);
  let remainder = landed - allocated.reduce((sum, value) => sum + value, 0n);
  const remainders = lineTotals.map((line, index) => ({
    index,
    remainder: line * landed % subtotal,
  })).sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1);
  for (let index = 0; remainder > 0n; index++, remainder--) {
    allocated[remainders[index % remainders.length].index] += 1n;
  }
  return allocated;
}
