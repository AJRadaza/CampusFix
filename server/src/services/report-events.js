import { randomUUID } from 'node:crypto';
import { audit } from '../repositories/audit.js';
export async function recordEvent(
  db,
  user,
  report,
  fromStatus,
  toStatus,
  note,
  action = 'report.status_change',
) {
  await db.execute(
    'INSERT INTO status_history (id,report_id,actor_id,from_status,to_status,note) VALUES (?,?,?,?,?,?)',
    [randomUUID(), report.id, user.id, fromStatus, toStatus, note],
  );
  await audit(user.id, action, 'report', report.id, { from: fromStatus, to: toStatus }, db);
  const recipients = new Set([report.reporter_id, report.assignee_id].filter(Boolean));
  const [coordinators] = await db.execute(
    "SELECT id FROM users WHERE role_id='coordinator' AND active=TRUE",
  );
  coordinators.forEach((u) => recipients.add(u.id));
  for (const userId of recipients)
    await db.execute('INSERT INTO notifications (id,user_id,report_id,message) VALUES (?,?,?,?)', [
      randomUUID(),
      userId,
      report.id,
      `${report.reference}: ${toStatus}. ${note.slice(0, 150)}`,
    ]);
}
