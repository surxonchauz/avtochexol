import type { Knex } from 'knex';

export const businessMigrationId = '0002-immutable-ledgers';

const statements = [
  `CREATE FUNCTION business_reject_immutable_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'This business history record is immutable; write a reversal or correction instead';
END;
$$ LANGUAGE plpgsql`,
  `CREATE TRIGGER business_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON business_audit_logs
  FOR EACH ROW EXECUTE FUNCTION business_reject_immutable_change()`,
  `CREATE TRIGGER business_inventory_movements_immutable
  BEFORE UPDATE OR DELETE ON business_inventory_movements
  FOR EACH ROW EXECUTE FUNCTION business_reject_immutable_change()`,
  `CREATE TRIGGER business_financial_transactions_immutable
  BEFORE UPDATE OR DELETE ON business_financial_transactions
  FOR EACH ROW EXECUTE FUNCTION business_reject_immutable_change()`,
  `CREATE TRIGGER business_payments_immutable
  BEFORE UPDATE OR DELETE ON business_payments
  FOR EACH ROW EXECUTE FUNCTION business_reject_immutable_change()`,
  `CREATE TRIGGER business_payment_allocations_immutable
  BEFORE UPDATE OR DELETE ON business_payment_allocations
  FOR EACH ROW EXECUTE FUNCTION business_reject_immutable_change()`,
  `CREATE TRIGGER business_order_materials_immutable
  BEFORE UPDATE OR DELETE ON business_order_materials
  FOR EACH ROW EXECUTE FUNCTION business_reject_immutable_change()`,
];

export async function up(transaction: Knex.Transaction) {
  for (const statement of statements) {
    await transaction.raw(statement);
  }
}
