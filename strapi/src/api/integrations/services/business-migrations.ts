import type { Core } from '@strapi/strapi';
import {
  businessMigrationId as initialMigrationId,
  up as applyBusinessSchema,
} from './business-migration-0001';
import {
  businessMigrationId as immutableLedgerMigrationId,
  up as applyImmutableLedgerSchema,
} from './business-migration-0002';

type MigrationQueryResult = { rows?: Array<{ migration_id: string }> };
const migrations = [
  { id: initialMigrationId, up: applyBusinessSchema },
  { id: immutableLedgerMigrationId, up: applyImmutableLedgerSchema },
] as const;

export async function runBusinessMigrations(strapi: Core.Strapi) {
  await strapi.db.connection.transaction(async (transaction) => {
    await transaction.raw('SELECT pg_advisory_xact_lock(154919682, 1)');
    await transaction.raw(`
      CREATE TABLE IF NOT EXISTS business_schema_migrations (
        migration_id TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    for (const migration of migrations) {
      const result = (await transaction.raw(
        'SELECT migration_id FROM business_schema_migrations WHERE migration_id = ?',
        [migration.id],
      )) as MigrationQueryResult;
      if (result.rows?.length) continue;

      await migration.up(transaction);
      await transaction.raw(
        'INSERT INTO business_schema_migrations (migration_id) VALUES (?)',
        [migration.id],
      );
      strapi.log.info(`Business database migration applied: ${migration.id}`);
    }
  });
}

export async function provisionBusinessAdmin(strapi: Core.Strapi) {
  const configuredEmail = process.env.BUSINESS_ADMIN_EMAIL?.trim().toLowerCase();
  if (!configuredEmail) return;

  const adminUser = await strapi.db.query('admin::user').findOne({
    where: { email: configuredEmail, isActive: true, blocked: false },
    select: ['id'],
  });
  if (!adminUser) {
    throw new Error('BUSINESS_ADMIN_EMAIL does not match an active Strapi admin account.');
  }

  await strapi.db.connection('business_admin_memberships')
    .insert({
      admin_user_id: adminUser.id,
      role: 'admin',
      is_active: true,
    })
    .onConflict('admin_user_id')
    .ignore();
}
