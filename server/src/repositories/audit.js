import { randomUUID } from 'node:crypto';
import { pool } from '../config/database.js';
export async function audit(
  actorId,
  action,
  entityType,
  entityId = null,
  details = null,
  db = pool,
) {
  await db.execute(
    'INSERT INTO audit_logs (id,actor_id,action,entity_type,entity_id,details) VALUES (?,?,?,?,?,?)',
    [randomUUID(), actorId, action, entityType, entityId, details ? JSON.stringify(details) : null],
  );
}
