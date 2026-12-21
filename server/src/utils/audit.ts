import { execute } from '../db/pool.js';
import { newId } from './crypto.js';
import { logger } from '../config/logger.js';

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function logAudit(entry: AuditEntry): Promise<void> {
  try {
    await execute(
      `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, metadata, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        newId(),
        entry.actorId ?? null,
        entry.action,
        entry.entityType,
        entry.entityId ?? null,
        entry.metadata ? JSON.stringify(entry.metadata) : null,
        entry.ipAddress ?? null,
      ]
    );
  } catch (err) {
    // Audit logging should not crash the request path
    logger.warn({ err, action: entry.action }, 'Failed to write audit log');
  }
}
