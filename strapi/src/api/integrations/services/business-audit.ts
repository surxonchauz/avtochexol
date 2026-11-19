import type { Knex } from 'knex';

type AuditValue =
  | string
  | number
  | boolean
  | null
  | AuditValue[]
  | { [key: string]: AuditValue };

export type BusinessAuditEvent = {
  actorAdminId: number | null;
  actorRole: 'admin' | 'operator' | null;
  action: string;
  entityType: string;
  entityId: string | number;
  beforeData?: { [key: string]: AuditValue } | null;
  afterData?: { [key: string]: AuditValue } | null;
  requestId?: string | null;
  reason?: string | null;
};

export async function writeBusinessAuditLog(
  transaction: Knex.Transaction,
  event: BusinessAuditEvent,
) {
  await transaction('business_audit_logs').insert({
    actor_admin_id: event.actorAdminId,
    actor_role: event.actorRole,
    action: event.action,
    entity_type: event.entityType,
    entity_id: String(event.entityId),
    before_data: event.beforeData ?? null,
    after_data: event.afterData ?? null,
    request_id: event.requestId ?? null,
    reason: event.reason ?? null,
  });
}
