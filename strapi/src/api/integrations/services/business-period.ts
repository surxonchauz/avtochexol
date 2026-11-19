import type { Knex } from 'knex';

export async function assertBusinessPeriodOpen(trx: Knex.Transaction, date: Date) {
  await trx.raw('SELECT pg_advisory_xact_lock(154919682, 2)');
  const closing = await trx('business_period_closings')
    .where({ status: 'closed' })
    .whereRaw(
      '(?::timestamptz AT TIME ZONE \'Asia/Tashkent\')::date BETWEEN period_start AND period_end',
      [date],
    )
    .first('id');
  if (closing) {
    throw Object.assign(
      new Error('Yopilgan hisobot davriga moliyaviy yoki operatsion yozuv kiritib bo‘lmaydi.'),
      { status: 409 },
    );
  }
}
