import { randomUUID } from 'node:crypto';
import { audit } from '../repositories/audit.js';
export async function recordEvent(
  db,
  user,
  report,
  fromStatus,
  toStatus,
  note,
  { action = 'report.status_change', photo = null } = {},
) {
  const eventId = randomUUID();
  await db.execute(
    'INSERT INTO status_history (id,report_id,actor_id,from_status,to_status,note) VALUES (?,?,?,?,?,?)',
    [eventId, report.id, user.id, fromStatus, toStatus, note],
  );
  if (photo) {
    await db.execute('INSERT INTO report_progress_photos (event_id,image_data) VALUES (?,?)', [
      eventId,
      photo,
    ]);
  }
  const details = { from: fromStatus, to: toStatus, ...(photo ? { photo: true, eventId } : {}) };
  await audit(user.id, action, 'report', report.id, details, db);
  const recipients = new Set([report.reporter_id, report.assignee_id].filter(Boolean));
  const [coordinators] = await db.execute(
    "SELECT id FROM users WHERE role_id='coordinator' AND active=TRUE",
  );
  coordinators.forEach((u) => recipients.add(u.id));
  const update = photo ? 'Progress photo added.' : `${toStatus}. ${note.slice(0, 150)}`;
  for (const userId of recipients)
    await db.execute('INSERT INTO notifications (id,user_id,report_id,message) VALUES (?,?,?,?)', [
      randomUUID(),
      userId,
      report.id,
      `${report.reference}: ${update}`,
    ]);
}
