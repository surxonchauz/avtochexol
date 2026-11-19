import { createHash, randomUUID } from 'node:crypto';
import type { Core } from '@strapi/strapi';
import type { Knex } from 'knex';
import { writeBusinessAuditLog, type BusinessAuditEvent } from '../../integrations/services/business-audit';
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
type BusinessError = Error & { status: number };
type QueryResult<T> = { rows: T[] };

const MAX_AMOUNT = 99999999999999999999n;
const ACCOUNT_TYPES = ['cash', 'bank', 'card', 'other'] as const;
type AccountType = typeof ACCOUNT_TYPES[number];
type PaymentType = 'customer_receipt' | 'supplier_payment' | 'refund' | 'expense_payment';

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

function entityId(value: unknown, label: string) {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) {
    fail(400, `${label} identifikatori xavfsiz butun son bo‘lishi kerak.`);
  }
  const raw = typeof value === 'number' ? String(value) : value;
  if (typeof raw !== 'string' || !/^[1-9]\d{0,18}$/.test(raw) || BigInt(raw) > 9223372036854775807n) {
    fail(400, `${label} noto‘g‘ri.`);
  }
  return raw;
}

function amount(value: unknown, label: string, allowZero = false) {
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

function dateValue(value: unknown, label: string): Date {
  if (value === undefined || value === null || value === '') return new Date();
  if (typeof value !== 'string') fail(400, `${label} noto‘g‘ri.`);
  const dateInput = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value)
    ? `${value}+05:00`
    : value;
  const date = new Date(dateInput);
  if (!Number.isFinite(date.getTime())) fail(400, `${label} noto‘g‘ri.`);
  return date;
}

function dateOnlyValue(value: unknown, label: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    fail(400, `${label} noto‘g‘ri.`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    fail(400, `${label} noto‘g‘ri.`);
  }
  return value;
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
    .insert({ actor_admin_id: actorId, scope, key, request_hash: hash })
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

function responseError(ctx: Context, error: unknown) {
  const candidate = error as Partial<BusinessError>;
  const databaseError = error as { code?: string };
  const status = databaseError?.code === '23505'
    ? 409
    : Number.isInteger(candidate?.status)
      ? candidate.status!
      : 500;
  if (status === 500) console.error('Business finance request failed:', error);
  ctx.status = status;
  ctx.body = {
    error: status === 500
      ? 'Moliyaviy so‘rovni bajarib bo‘lmadi. Keyinroq qayta urinib ko‘ring.'
      : status === 409
        ? 'Yozuv avval kiritilgan yoki amaldagi qoldiq yetarli emas.'
        : candidate.message,
  };
}

function ensureAdmin(actor: Actor) {
  if (actor.role !== 'admin') fail(403, 'Bu amal uchun administrator huquqi kerak.');
}

function paymentScope(type: PaymentType) {
  return `finance-payment-${type}`;
}

function reportDate(value: unknown, label: string) {
  const raw = dateOnlyValue(value, label);
  return raw;
}

function dayNumber(date: string) {
  return Date.parse(`${date}T00:00:00.000Z`) / 86400000;
}

function dateFromDayNumber(day: number) {
  return new Date(day * 86400000).toISOString().slice(0, 10);
}

function signedMoney(value: bigint) {
  return value.toString();
}

function percentChange(current: bigint, previous: bigint) {
  if (previous === 0n) return null;
  const absolute = (current - previous) * 10000n;
  const magnitude = (absolute < 0n ? -absolute : absolute) / (previous < 0n ? -previous : previous);
  const rounded = absolute < 0n ? -magnitude : magnitude;
  const whole = rounded / 100n;
  const fraction = String(rounded % 100n).padStart(2, '0');
  return `${whole}.${fraction}`;
}

function comparison(current: bigint, previous: bigint) {
  return {
    current: signedMoney(current),
    previous: signedMoney(previous),
    change: signedMoney(current - previous),
    changePercent: percentChange(current, previous),
  };
}

function localDateRange(query: Knex.QueryBuilder, column: string, from: string, to: string) {
  query.whereRaw(`(${column} AT TIME ZONE 'Asia/Tashkent')::date BETWEEN ?::date AND ?::date`, [from, to]);
  return query;
}

async function reportTotals(db: Knex | Knex.Transaction, from: string, to: string) {
  const [sales, directCosts, materialCosts, expenseTotals, cashTotals, inventory, cashBalances, receivables, payables] = await Promise.all([
    localDateRange(
      db('business_orders').where({ status: 'delivered' }),
      'delivered_at', from, to,
    )
      .sum({
        gross: 'gross_total_uzs',
        discounts: 'discount_uzs',
        net: 'net_total_uzs',
      })
      .first(),
    localDateRange(
      db('business_order_items as i')
        .join('business_orders as o', 'o.id', 'i.order_id')
        .where({ 'o.status': 'delivered' }),
      'o.delivered_at', from, to,
    )
      .sum({
        labor: 'i.direct_labor_cost_uzs',
        other: 'i.other_direct_cost_uzs',
      })
      .first(),
    localDateRange(
      db('business_inventory_movements as m')
        .leftJoin('business_inventory_movements as original', 'original.id', 'm.reversal_of_id')
        .where((builder) => {
          builder.where({ 'm.movement_type': 'order_consumption', 'm.direction': -1 })
            .orWhere((reversal) => reversal
              .where({ 'm.movement_type': 'reversal', 'm.direction': 1, 'original.movement_type': 'order_consumption' }));
        }),
      'm.occurred_at', from, to,
    )
      .sum({
        total: db.raw('CASE WHEN m.movement_type = ? THEN m.total_cost_uzs ELSE -m.total_cost_uzs END', ['order_consumption']),
      })
      .first(),
    localDateRange(
      db('business_expenses as e')
        .join('business_expense_categories as c', 'c.id', 'e.category_id')
        .whereNot('e.status', 'cancelled'),
      'e.incurred_at', from, to,
    )
      .sum({
        direct: db.raw('CASE WHEN c.expense_class = ? THEN e.amount_uzs ELSE 0 END', ['direct']),
        operating: db.raw('CASE WHEN c.expense_class = ? THEN e.amount_uzs ELSE 0 END', ['operating']),
        other: db.raw('CASE WHEN c.expense_class = ? THEN e.amount_uzs ELSE 0 END', ['other']),
        incurred: 'e.amount_uzs',
      })
      .first(),
    localDateRange(
      db('business_financial_transactions').where({ status: 'posted' }),
      'occurred_at', from, to,
    )
      .select('transaction_type', 'direction')
      .sum({ amount: 'amount_uzs' })
      .groupBy('transaction_type', 'direction'),
    db('business_materials')
      .where({ is_active: true })
      .sum({ value: db.raw('round(quantity_on_hand * weighted_average_unit_cost_uzs)') })
      .first(),
    db('business_cash_account_balance_view')
      .sum({ value: 'balance_uzs' })
      .first(),
    db('business_customer_balance_view')
      .sum({ value: 'receivable_uzs' })
      .first(),
    db('business_supplier_balance_view')
      .sum({ value: 'payable_uzs' })
      .first(),
  ]);
  const integer = (value: unknown) => BigInt(String(value ?? '0'));
  const grossSales = integer(sales?.gross);
  const discounts = integer(sales?.discounts);
  const netSales = integer(sales?.net);
  const materialConsumption = integer(materialCosts?.total);
  const directLabor = integer(directCosts?.labor);
  const orderOtherDirect = integer(directCosts?.other);
  const directExpenses = integer(expenseTotals?.direct);
  const operatingExpenses = integer(expenseTotals?.operating);
  const otherExpenses = integer(expenseTotals?.other);
  const grossProfit = netSales - materialConsumption - directLabor - orderOtherDirect - directExpenses;
  const operatingProfit = grossProfit - operatingExpenses;
  const netProfit = operatingProfit - otherExpenses;
  const flow = new Map<string, bigint>();
  for (const row of cashTotals as Array<{ transaction_type: string; direction: number; amount: string | number }>) {
    const type = row.transaction_type;
    flow.set(type, (flow.get(type) ?? 0n) + integer(row.amount) * BigInt(row.direction));
  }
  const customerReceipts = flow.get('customer_receipt') ?? 0n;
  const refunds = -(flow.get('refund') ?? 0n);
  const supplierPayments = -(flow.get('supplier_payment') ?? 0n);
  const expensePayments = -(flow.get('expense_payment') ?? 0n);
  const netCashFlow = customerReceipts + refunds + supplierPayments + expensePayments
    + (flow.get('authorized_correction') ?? 0n);
  return {
    sales: {
      gross: grossSales,
      discounts,
      net: netSales,
    },
    profitAndLoss: {
      materialConsumption,
      directLabor,
      otherDirectCosts: orderOtherDirect,
      directExpenses,
      grossProfit,
      operatingExpenses,
      operatingProfit,
      otherExpenses,
      netProfit,
    },
    expenses: {
      incurred: integer(expenseTotals?.incurred),
      direct: directExpenses,
      operating: operatingExpenses,
      other: otherExpenses,
      paid: expensePayments,
    },
    cashFlow: {
      customerReceipts,
      refunds,
      supplierPayments,
      expensePayments,
      net: netCashFlow,
    },
    snapshots: {
      cashAndAccounts: integer(cashBalances?.value),
      receivables: integer(receivables?.value),
      payables: integer(payables?.value),
      inventoryValuation: integer(inventory?.value),
      inventoryValuationBasis: 'Joriy qoldiq × joriy o‘rtacha tannarx; davr oxiridagi tarixiy qoldiq emas.',
      balancesAsOf: new Date().toISOString(),
    },
  };
}

function serializableTotals(totals: Awaited<ReturnType<typeof reportTotals>>) {
  return JSON.parse(JSON.stringify(totals, (_key, value: unknown) =>
    typeof value === 'bigint' ? value.toString() : value,
  )) as NonNullable<BusinessAuditEvent['afterData']>;
}

function totalsMetrics(totals: Awaited<ReturnType<typeof reportTotals>>) {
  return {
    grossSales: totals.sales.gross,
    discounts: totals.sales.discounts,
    netSales: totals.sales.net,
    materialConsumption: totals.profitAndLoss.materialConsumption,
    directCosts: totals.profitAndLoss.directLabor + totals.profitAndLoss.otherDirectCosts + totals.profitAndLoss.directExpenses,
    grossProfit: totals.profitAndLoss.grossProfit,
    operatingExpenses: totals.profitAndLoss.operatingExpenses,
    otherExpenses: totals.profitAndLoss.otherExpenses,
    netProfit: totals.profitAndLoss.netProfit,
    customerReceipts: totals.cashFlow.customerReceipts,
    refunds: totals.cashFlow.refunds,
    supplierPayments: totals.cashFlow.supplierPayments,
    expensePayments: totals.cashFlow.expensePayments,
    netCashFlow: totals.cashFlow.net,
    expensesIncurred: totals.expenses.incurred,
  };
}

export default ({ strapi }: { strapi: Core.Strapi }) => ({
  async overview(ctx: Context) {
    try {
      const db = strapi.db.connection;
      const [accounts, customers, suppliers, orders, purchases, expenses, categories, payments] = await Promise.all([
        db('business_cash_account_balance_view as b')
          .join('business_cash_accounts as a', 'a.id', 'b.account_id')
          .where('a.is_active', true)
          .select('a.id', 'a.name', 'a.account_type', 'b.balance_uzs')
          .orderBy('a.name', 'asc'),
        db('business_customer_balance_view as b')
          .join('business_customers as c', 'c.id', 'b.customer_id')
          .where('c.is_active', true)
          .select('c.id', 'c.name', 'c.phone', 'b.receivable_uzs')
          .whereRaw('b.receivable_uzs > 0')
          .orderBy('b.receivable_uzs', 'desc')
          .limit(100),
        db('business_supplier_balance_view as b')
          .join('business_suppliers as s', 's.id', 'b.supplier_id')
          .where('s.is_active', true)
          .select('s.id', 's.name', 's.phone', 'b.payable_uzs')
          .whereRaw('b.payable_uzs > 0')
          .orderBy('b.payable_uzs', 'desc')
          .limit(100),
        db('business_orders as o')
          .join('business_customers as c', 'c.id', 'o.customer_id')
          .leftJoin('business_payment_allocations as a', 'a.order_id', 'o.id')
          .leftJoin('business_payments as p', function joinPayment() {
            this.on('p.id', '=', 'a.payment_id').andOnIn('p.payment_type', ['customer_receipt', 'refund']);
          })
          .whereNot('o.status', 'cancelled')
          .groupBy('o.id', 'c.name')
          .select('o.id', 'o.order_no', 'o.net_total_uzs', 'c.name as customer_name')
          .select(db.raw(
            'COALESCE(SUM(CASE WHEN p.payment_type = ? THEN a.amount_uzs WHEN p.payment_type = ? THEN -a.amount_uzs ELSE 0 END), 0)::NUMERIC(20,0) AS received_uzs',
            ['customer_receipt', 'refund'],
          ))
          .select(db.raw(
            '(o.net_total_uzs - COALESCE(SUM(CASE WHEN p.payment_type = ? THEN a.amount_uzs WHEN p.payment_type = ? THEN -a.amount_uzs ELSE 0 END), 0))::NUMERIC(20,0) AS balance_uzs',
            ['customer_receipt', 'refund'],
          ))
          .havingRaw(
            '(o.net_total_uzs - COALESCE(SUM(CASE WHEN p.payment_type = ? THEN a.amount_uzs WHEN p.payment_type = ? THEN -a.amount_uzs ELSE 0 END), 0) > 0) OR COALESCE(SUM(CASE WHEN p.payment_type = ? THEN a.amount_uzs WHEN p.payment_type = ? THEN -a.amount_uzs ELSE 0 END), 0) > 0',
            ['customer_receipt', 'refund', 'customer_receipt', 'refund'],
          )
          .orderBy('o.id', 'desc')
          .limit(100),
        db('business_purchases as pu')
          .join('business_suppliers as s', 's.id', 'pu.supplier_id')
          .leftJoin('business_payment_allocations as a', 'a.purchase_id', 'pu.id')
          .leftJoin('business_payments as p', function joinPayment() {
            this.on('p.id', '=', 'a.payment_id').andOn('p.payment_type', '=', db.raw('?', ['supplier_payment']));
          })
          .where('pu.status', 'posted')
          .groupBy('pu.id', 's.name')
          .select('pu.id', 'pu.purchase_no', 'pu.total_uzs', 'pu.due_date', 's.name as supplier_name')
          .select(db.raw('(pu.total_uzs - COALESCE(SUM(a.amount_uzs), 0))::NUMERIC(20,0) AS balance_uzs'))
          .havingRaw('pu.total_uzs - COALESCE(SUM(a.amount_uzs), 0) > 0')
          .orderBy('pu.id', 'desc')
          .limit(100),
        db('business_expenses as e')
          .join('business_expense_categories as c', 'c.id', 'e.category_id')
          .leftJoin('business_payments as p', function joinPayment() {
            this.on('p.expense_id', '=', 'e.id').andOn('p.payment_type', '=', db.raw('?', ['expense_payment']));
          })
          .whereNot('e.status', 'cancelled')
          .groupBy('e.id', 'c.name')
          .select('e.id', 'e.description', 'e.amount_uzs', 'e.incurred_at', 'e.due_date', 'e.status', 'c.name as category_name')
          .select(db.raw('(e.amount_uzs - COALESCE(SUM(p.amount_uzs), 0))::NUMERIC(20,0) AS balance_uzs'))
          .havingRaw('e.amount_uzs - COALESCE(SUM(p.amount_uzs), 0) > 0')
          .orderBy('e.incurred_at', 'desc')
          .limit(100),
        db('business_expense_categories')
          .where({ is_active: true })
          .select('id', 'name', 'expense_class')
          .orderBy('name', 'asc'),
        db('business_payments as p')
          .leftJoin('business_customers as c', 'c.id', 'p.customer_id')
          .leftJoin('business_suppliers as s', 's.id', 'p.supplier_id')
          .leftJoin('business_expenses as e', 'e.id', 'p.expense_id')
          .join('business_cash_accounts as a', 'a.id', 'p.account_id')
          .select('p.id', 'p.payment_type', 'p.amount_uzs', 'p.paid_at', 'p.reference',
            'c.name as customer_name', 's.name as supplier_name',
            'e.description as expense_description', 'a.name as account_name')
          .orderBy('p.paid_at', 'desc')
          .orderBy('p.id', 'desc')
          .limit(100),
      ]);
      ctx.body = { data: { accounts, customers, suppliers, orders, purchases, expenses, categories, payments } };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async reports(ctx: Context) {
    try {
      const from = reportDate(ctx.request.query.from, 'Boshlanish sanasi');
      const to = reportDate(ctx.request.query.to, 'Tugash sanasi');
      const days = dayNumber(to) - dayNumber(from) + 1;
      if (days < 1 || days > 3660) fail(400, 'Hisobot davri 1 kundan 10 yilgacha bo‘lishi kerak.');
      const previousFrom = dateFromDayNumber(dayNumber(from) - days);
      const previousTo = dateFromDayNumber(dayNumber(from) - 1);
      const [current, previous] = await Promise.all([
        reportTotals(strapi.db.connection, from, to),
        reportTotals(strapi.db.connection, previousFrom, previousTo),
      ]);
      const currentMetrics = totalsMetrics(current);
      const previousMetrics = totalsMetrics(previous);
      const changes = Object.fromEntries(
        Object.entries(currentMetrics).map(([key, value]) => [
          key,
          comparison(value, previousMetrics[key as keyof typeof previousMetrics]),
        ]),
      );
      ctx.body = {
        data: {
          period: { from, to, previousFrom, previousTo, days, timezone: 'Asia/Tashkent' },
          basis: {
            profitAndLoss: 'Buyurtma topshirilgan vaqt bo‘yicha hisoblash (akkruel); material va xarajatlar o‘z qayd sanasi bo‘yicha.',
            cashFlow: 'Pul tranzaksiyasi qayd etilgan sana bo‘yicha.',
            inventory: 'Joriy qoldiq va o‘rtacha tannarx asosidagi snapshot.',
          },
          current: serializableTotals(current),
          previous: serializableTotals(previous),
          changes: Object.fromEntries(
            Object.entries(changes).map(([key, value]) => [key, {
              current: value.current,
              previous: value.previous,
              change: value.change,
              changePercent: value.changePercent,
            }]),
          ),
        },
      };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async periods(ctx: Context) {
    try {
      const closings = await strapi.db.connection('business_period_closings as p')
        .join('admin_users as a', 'a.id', 'p.closed_by_admin_id')
        .leftJoin('admin_users as r', 'r.id', 'p.reopened_by_admin_id')
        .select(
          'p.id', 'p.period_start', 'p.period_end', 'p.status', 'p.closed_at',
          'p.reopened_at', 'p.reason',
          'a.firstname as closed_by_firstname', 'a.lastname as closed_by_lastname',
          'r.firstname as reopened_by_firstname', 'r.lastname as reopened_by_lastname',
        )
        .orderBy('p.period_start', 'desc')
        .limit(120);
      ctx.body = { data: closings };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async closePeriod(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      ensureAdmin(actor);
      const input = record(ctx.request.body);
      if (!input || typeof input.month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)) {
        fail(400, 'Yopiladigan oy YYYY-AA formatida bo‘lishi kerak.');
      }
      const [yearText, monthText] = input.month.split('-');
      const year = Number(yearText);
      const month = Number(monthText);
      if (year < 2000 || year > 9999) fail(400, 'Yil noto‘g‘ri.');
      const periodStart = `${input.month}-01`;
      const periodEnd = dateFromDayNumber(Date.UTC(year, month, 0) / 86400000);
      const reason = text(input.reason, 'Izoh', 1000, true)!;
      const currentMonthParts = new Intl.DateTimeFormat('en', {
        year: 'numeric',
        month: '2-digit',
        timeZone: 'Asia/Tashkent',
      }).formatToParts(new Date());
      const currentMonth = `${currentMonthParts.find((part) => part.type === 'year')!.value}-${currentMonthParts.find((part) => part.type === 'month')!.value}`;
      if (input.month >= currentMonth) fail(400, 'Faqat tugagan oy yopilishi mumkin.');
      const result = await strapi.db.connection.transaction(async (trx) => {
        await trx.raw('SELECT pg_advisory_xact_lock(154919682, 2)');
        const existing = await trx('business_period_closings')
          .where({ period_start: periodStart, period_end: periodEnd })
          .forUpdate()
          .first();
        if (existing?.status === 'closed') fail(409, 'Bu oy allaqachon yopilgan.');
        const snapshot = serializableTotals(await reportTotals(trx, periodStart, periodEnd));
        const now = new Date();
        let closingId: string;
        if (existing) {
          await trx('business_period_closings').where({ id: existing.id }).update({
            status: 'closed',
            closed_at: now,
            closed_by_admin_id: actor.id,
            reopened_at: null,
            reopened_by_admin_id: null,
            reason,
          });
          closingId = String(existing.id);
        } else {
          const [closing] = await trx('business_period_closings')
            .insert({
              period_start: periodStart,
              period_end: periodEnd,
              status: 'closed',
              closed_at: now,
              closed_by_admin_id: actor.id,
              reason,
            })
            .returning(['id']);
          closingId = String(closing.id);
        }
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id,
          actorRole: actor.role,
          action: existing ? 'period.reclosed' : 'period.closed',
          entityType: 'period_closing',
          entityId: closingId,
          beforeData: existing ? { status: existing.status, reason: existing.reason } : null,
          afterData: { periodStart, periodEnd, status: 'closed', snapshot },
          reason,
        });
        return { id: closingId, periodStart, periodEnd, status: 'closed' };
      });
      ctx.status = 201;
      ctx.body = { data: result };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async reopenPeriod(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      ensureAdmin(actor);
      const closingId = entityId(ctx.request.params.id, 'Yopilgan davr');
      const input = record(ctx.request.body);
      const reason = text(input?.reason, 'Qayta ochish sababi', 1000, true)!;
      const result = await strapi.db.connection.transaction(async (trx) => {
        await trx.raw('SELECT pg_advisory_xact_lock(154919682, 2)');
        const closing = await trx('business_period_closings')
          .where({ id: closingId })
          .forUpdate()
          .first('id', 'period_start', 'period_end', 'status', 'reason');
        if (!closing) fail(404, 'Yopilgan davr topilmadi.');
        if (closing.status !== 'closed') fail(409, 'Bu davr allaqachon qayta ochilgan.');
        const now = new Date();
        await trx('business_period_closings').where({ id: closingId }).update({
          status: 'reopened',
          reopened_at: now,
          reopened_by_admin_id: actor.id,
          reason,
        });
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id,
          actorRole: actor.role,
          action: 'period.reopened',
          entityType: 'period_closing',
          entityId: closingId,
          beforeData: { status: closing.status, reason: closing.reason },
          afterData: { status: 'reopened', reopenedAt: now.toISOString() },
          reason,
        });
        return { id: closingId, periodStart: closing.period_start, periodEnd: closing.period_end, status: 'reopened' };
      });
      ctx.body = { data: result };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async createAccount(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      ensureAdmin(actor);
      const input = record(ctx.request.body);
      if (!input) fail(400, 'Hisob ma’lumotlari noto‘g‘ri.');
      const name = text(input.name, 'Hisob nomi', 120, true)!;
      const accountType = input.accountType;
      if (typeof accountType !== 'string' || !ACCOUNT_TYPES.includes(accountType as AccountType)) {
        fail(400, 'Hisob turini tanlang.');
      }
      const openingBalance = amount(input.openingBalance ?? '0', 'Boshlang‘ich qoldiq', true);
      const occurredAt = dateValue(input.occurredAt, 'Boshlang‘ich sana');
      const notes = text(input.notes, 'Izoh', 1000);
      const result = await strapi.db.connection.transaction(async (trx) => {
        if (openingBalance > 0n) await assertBusinessPeriodOpen(trx, occurredAt);
        const [account] = await trx('business_cash_accounts')
          .insert({ name, account_type: accountType, created_by_admin_id: actor.id })
          .returning(['id', 'name', 'account_type']);
        let movementId: string | null = null;
        if (openingBalance > 0n) {
          const [movement] = await trx('business_financial_transactions')
            .insert({
              account_id: account.id, transaction_type: 'opening_balance', direction: 1,
              amount_uzs: openingBalance.toString(), occurred_at: occurredAt,
              status: 'posted', notes, created_by_admin_id: actor.id,
            })
            .returning(['id']);
          movementId = String(movement.id);
        }
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'cash_account.created', entityType: 'cash_account',
          entityId: String(account.id),
          afterData: { name, accountType, openingBalanceUzs: openingBalance.toString(), movementId },
        });
        return { ...account, movementId };
      });
      ctx.status = 201;
      ctx.body = { data: result };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async createExpenseCategory(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      ensureAdmin(actor);
      const input = record(ctx.request.body);
      if (!input) fail(400, 'Xarajat turi ma’lumotlari noto‘g‘ri.');
      const name = text(input.name, 'Kategoriya nomi', 120, true)!;
      const expenseClass = input.expenseClass;
      if (typeof expenseClass !== 'string' || !['direct', 'operating', 'other'].includes(expenseClass)) {
        fail(400, 'Xarajat turini tanlang.');
      }
      const result = await strapi.db.connection.transaction(async (trx) => {
        const [category] = await trx('business_expense_categories')
          .insert({ name, expense_class: expenseClass })
          .returning(['id', 'name', 'expense_class']);
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'expense_category.created', entityType: 'expense_category',
          entityId: String(category.id), afterData: { name, expenseClass },
        });
        return category;
      });
      ctx.status = 201;
      ctx.body = { data: result };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async createExpense(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      ensureAdmin(actor);
      const input = record(ctx.request.body);
      if (!input) fail(400, 'Xarajat ma’lumotlari noto‘g‘ri.');
      const categoryId = entityId(input.categoryId, 'Xarajat kategoriyasi');
      const description = text(input.description, 'Xarajat nomi', 240, true)!;
      const expenseAmount = amount(input.amount, 'Xarajat summasi');
      const incurredAt = dateValue(input.incurredAt, 'Xarajat sanasi');
      const dueDate = input.dueDate ? dateOnlyValue(input.dueDate, 'To‘lov muddati') : null;
      const notes = text(input.notes, 'Izoh', 3000);
      const key = idempotencyKey(ctx);
      const hash = requestHash(input);
      const result = await strapi.db.connection.transaction(async (trx) => {
        const idem = await beginIdempotent(trx, actor.id, 'create-expense', key, hash);
        if (idem.resource_id) {
          const existing = await trx('business_expenses')
            .where({ id: idem.resource_id })
            .first('id', 'description', 'amount_uzs', 'status');
          if (!existing) fail(409, 'Takroriy xarajat yozuvi topilmadi.');
          return { ...existing, replayed: true };
        }
        await assertBusinessPeriodOpen(trx, incurredAt);
        const category = await trx('business_expense_categories')
          .where({ id: categoryId, is_active: true })
          .first('id', 'name');
        if (!category) fail(400, 'Xarajat kategoriyasi topilmadi yoki faol emas.');
        const [expense] = await trx('business_expenses')
          .insert({
            category_id: categoryId,
            description,
            amount_uzs: expenseAmount.toString(),
            incurred_at: incurredAt,
            due_date: dueDate,
            status: dueDate ? 'due' : 'planned',
            notes,
            created_by_admin_id: actor.id,
          })
          .returning(['id', 'description', 'amount_uzs', 'status']);
        await trx('business_idempotency_keys').where({ id: idem.id }).update({
          resource_type: 'business_expense',
          resource_id: expense.id,
        });
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'expense.created', entityType: 'expense',
          entityId: String(expense.id),
          afterData: { categoryId, description, amountUzs: expenseAmount.toString(), incurredAt: incurredAt.toISOString(), dueDate, status: expense.status },
        });
        return { ...expense, replayed: false };
      });
      ctx.status = result.replayed ? 200 : 201;
      ctx.body = { data: result };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async createPayment(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      ensureAdmin(actor);
      const input = record(ctx.request.body);
      if (!input) fail(400, 'To‘lov ma’lumotlari noto‘g‘ri.');
      const type = input.paymentType as PaymentType;
      if (!['customer_receipt', 'supplier_payment', 'refund', 'expense_payment'].includes(String(type))) {
        fail(400, 'To‘lov turini tanlang.');
      }
      const accountId = entityId(input.accountId, 'Hisob');
      const paymentAmount = amount(input.amount, 'To‘lov summasi');
      const paidAt = dateValue(input.paidAt, 'To‘lov sanasi');
      const reference = text(input.reference, 'To‘lov raqami yoki izohi', 200);
      const notes = text(input.notes, 'Izoh', 2000);
      const orderId = type === 'customer_receipt' || type === 'refund'
        ? entityId(input.orderId, 'Buyurtma')
        : null;
      const purchaseId = type === 'supplier_payment'
        ? entityId(input.purchaseId, 'Xarid')
        : null;
      const expenseId = type === 'expense_payment'
        ? entityId(input.expenseId, 'Xarajat')
        : null;
      const scope = paymentScope(type);
      const key = idempotencyKey(ctx);
      const hash = requestHash(input);
      const result = await strapi.db.connection.transaction(async (trx) => {
        const idem = await beginIdempotent(trx, actor.id, scope, key, hash);
        if (idem.resource_id) {
          const old = await trx('business_payments')
            .where({ id: idem.resource_id })
            .first('id', 'financial_transaction_id');
          if (!old) fail(409, 'Takroriy to‘lov yozuvi topilmadi.');
          return { id: String(old.id), replayed: true };
        }
        await assertBusinessPeriodOpen(trx, paidAt);
        const account = await trx('business_cash_accounts')
          .where({ id: accountId, is_active: true })
          .forUpdate()
          .first('id');
        if (!account) fail(400, 'Hisob topilmadi yoki faol emas.');
        if (type !== 'customer_receipt') {
          const accountBalance = await trx('business_cash_account_balance_view')
            .where({ account_id: accountId })
            .first('balance_uzs');
          if (BigInt(String(accountBalance?.balance_uzs ?? 0)) < paymentAmount) {
            fail(409, 'Tanlangan hisobda to‘lov uchun mablag‘ yetarli emas.');
          }
        }

        let customerId: string | null = null;
        let supplierId: string | null = null;
        if (orderId) {
          const order = await trx('business_orders').where({ id: orderId }).forUpdate().first('id', 'customer_id', 'net_total_uzs', 'status');
          if (!order || order.status === 'cancelled') fail(400, 'Buyurtma topilmadi yoki bekor qilingan.');
          customerId = String(order.customer_id);
          const aggregates = await trx('business_payment_allocations as a')
            .join('business_payments as p', 'p.id', 'a.payment_id')
            .where('a.order_id', orderId)
            .whereIn('p.payment_type', ['customer_receipt', 'refund'])
            .sum({
              receipts: trx.raw('CASE WHEN p.payment_type = ? THEN a.amount_uzs ELSE 0 END', ['customer_receipt']),
              refunds: trx.raw('CASE WHEN p.payment_type = ? THEN a.amount_uzs ELSE 0 END', ['refund']),
            })
            .first();
          const received = BigInt(String(aggregates?.receipts ?? 0));
          const refunded = BigInt(String(aggregates?.refunds ?? 0));
          if (type === 'customer_receipt' && paymentAmount > BigInt(order.net_total_uzs) - received + refunded) {
            fail(409, 'To‘lov buyurtma bo‘yicha qolgan qarzdan oshib ketdi.');
          }
          if (type === 'refund' && paymentAmount > received - refunded) {
            fail(409, 'Qaytariladigan summa mijozdan olingan sof to‘lovdan oshib ketdi.');
          }
        }
        if (purchaseId) {
          const purchase = await trx('business_purchases').where({ id: purchaseId }).forUpdate().first('id', 'supplier_id', 'total_uzs', 'status');
          if (!purchase || purchase.status !== 'posted') fail(400, 'Xarid topilmadi yoki tasdiqlanmagan.');
          supplierId = String(purchase.supplier_id);
          const paid = await trx('business_payment_allocations as a')
            .join('business_payments as p', 'p.id', 'a.payment_id')
            .where({ 'a.purchase_id': purchaseId, 'p.payment_type': 'supplier_payment' })
            .sum({ total: 'a.amount_uzs' })
            .first();
          if (paymentAmount > BigInt(purchase.total_uzs) - BigInt(String(paid?.total ?? 0))) {
            fail(409, 'To‘lov xarid bo‘yicha qolgan qarzdan oshib ketmasligi kerak.');
          }
        }
        if (expenseId) {
          const expense = await trx('business_expenses').where({ id: expenseId }).forUpdate().first('id', 'amount_uzs', 'status');
          if (!expense || expense.status === 'cancelled') fail(400, 'Xarajat topilmadi yoki bekor qilingan.');
          const paid = await trx('business_payments')
            .where({ expense_id: expenseId, payment_type: 'expense_payment' })
            .sum({ total: 'amount_uzs' })
            .first();
          if (paymentAmount > BigInt(expense.amount_uzs) - BigInt(String(paid?.total ?? 0))) {
            fail(409, 'To‘lov xarajatning qolgan summasidan oshib ketdi.');
          }
        }

        const direction = type === 'customer_receipt' ? 1 : -1;
        const transactionType = type;
        const [financial] = await trx('business_financial_transactions')
          .insert({
            account_id: accountId,
            transaction_type: transactionType,
            direction,
            amount_uzs: paymentAmount.toString(),
            occurred_at: paidAt,
            status: 'posted',
            notes,
            created_by_admin_id: actor.id,
            idempotency_key_id: idem.id,
          })
          .returning(['id']);
        const [payment] = await trx('business_payments')
          .insert({
            payment_type: type,
            customer_id: customerId,
            supplier_id: supplierId,
            expense_id: expenseId,
            amount_uzs: paymentAmount.toString(),
            account_id: accountId,
            financial_transaction_id: financial.id,
            paid_at: paidAt,
            reference,
            idempotency_key_id: idem.id,
            created_by_admin_id: actor.id,
          })
          .returning(['id']);
        if (orderId || purchaseId) {
          await trx('business_payment_allocations').insert({
            payment_id: payment.id,
            order_id: orderId,
            purchase_id: purchaseId,
            amount_uzs: paymentAmount.toString(),
          });
        }
        if (expenseId) {
          const paid = await trx('business_payments')
            .where({ expense_id: expenseId, payment_type: 'expense_payment' })
            .sum({ total: 'amount_uzs' })
            .first();
          const isPaid = BigInt(String(paid?.total ?? 0)) === BigInt((await trx('business_expenses').where({ id: expenseId }).first('amount_uzs'))!.amount_uzs);
          await trx('business_expenses').where({ id: expenseId }).update({
            status: isPaid ? 'paid' : 'part_paid',
            updated_at: new Date(),
          });
        }
        await trx('business_idempotency_keys').where({ id: idem.id }).update({
          resource_type: 'business_payment', resource_id: payment.id,
        });
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'payment.recorded', entityType: 'payment',
          entityId: String(payment.id),
          afterData: {
            paymentType: type, amountUzs: paymentAmount.toString(), accountId,
            orderId, purchaseId, expenseId, financialTransactionId: String(financial.id),
          },
        });
        return { id: String(payment.id), financialTransactionId: String(financial.id), replayed: false };
      });
      ctx.status = result.replayed ? 200 : 201;
      ctx.body = { data: result };
    } catch (error) {
      responseError(ctx, error);
    }
  },

  async transfer(ctx: Context) {
    try {
      const actor = actorFrom(ctx);
      ensureAdmin(actor);
      const input = record(ctx.request.body);
      if (!input) fail(400, 'Pul o‘tkazmasi ma’lumotlari noto‘g‘ri.');
      const fromAccountId = entityId(input.fromAccountId, 'Pul yechiladigan hisob');
      const toAccountId = entityId(input.toAccountId, 'Pul tushadigan hisob');
      if (fromAccountId === toAccountId) fail(400, 'O‘tkazma uchun ikki xil hisob tanlang.');
      const transferAmount = amount(input.amount, 'O‘tkazma summasi');
      const occurredAt = dateValue(input.occurredAt, 'O‘tkazma sanasi');
      const notes = text(input.notes, 'Izoh', 2000);
      const key = idempotencyKey(ctx);
      const hash = requestHash(input);
      const result = await strapi.db.connection.transaction(async (trx) => {
        const idem = await beginIdempotent(trx, actor.id, 'finance-transfer', key, hash);
        if (idem.resource_id) {
          const original = await trx('business_financial_transactions').where({ id: idem.resource_id }).first('transfer_group_id');
          if (!original?.transfer_group_id) fail(409, 'Takroriy o‘tkazma yozuvi topilmadi.');
          return { transferGroupId: String(original.transfer_group_id), replayed: true };
        }
        await assertBusinessPeriodOpen(trx, occurredAt);
        const accounts = await trx('business_cash_accounts')
          .whereIn('id', [fromAccountId, toAccountId])
          .where({ is_active: true })
          .orderBy('id', 'asc')
          .forUpdate()
          .select('id');
        if (accounts.length !== 2) fail(400, 'Hisoblardan biri topilmadi yoki faol emas.');
        const fromBalance = await trx('business_cash_account_balance_view').where({ account_id: fromAccountId }).first('balance_uzs');
        if (BigInt(String(fromBalance?.balance_uzs ?? 0)) < transferAmount) fail(409, 'Pul yechiladigan hisobda mablag‘ yetarli emas.');
        const transferGroupId = randomUUID();
        const [out] = await trx('business_financial_transactions')
          .insert({
            account_id: fromAccountId, transaction_type: 'transfer_out', direction: -1,
            amount_uzs: transferAmount.toString(), occurred_at: occurredAt, status: 'posted',
            transfer_group_id: transferGroupId, notes, created_by_admin_id: actor.id,
            idempotency_key_id: idem.id,
          })
          .returning(['id']);
        await trx('business_financial_transactions').insert({
          account_id: toAccountId, transaction_type: 'transfer_in', direction: 1,
          amount_uzs: transferAmount.toString(), occurred_at: occurredAt, status: 'posted',
          transfer_group_id: transferGroupId, notes, created_by_admin_id: actor.id,
        });
        await trx('business_idempotency_keys').where({ id: idem.id }).update({
          resource_type: 'business_transfer', resource_id: out.id,
        });
        await writeBusinessAuditLog(trx, {
          actorAdminId: actor.id, actorRole: actor.role,
          action: 'cash.transfer', entityType: 'cash_transfer',
          entityId: transferGroupId,
          afterData: { fromAccountId, toAccountId, amountUzs: transferAmount.toString(), transferGroupId },
        });
        return { transferGroupId, replayed: false };
      });
      ctx.status = result.replayed ? 200 : 201;
      ctx.body = { data: result };
    } catch (error) {
      responseError(ctx, error);
    }
  },
});
