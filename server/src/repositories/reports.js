import { pool } from '../config/database.js';
import { HttpError } from '../middleware/errors.js';
import { canReadReport } from '../services/workflow.js';
export const reportSelect = `SELECT r.*,(SELECT COUNT(*) FROM report_photos p WHERE p.report_id=r.id) AS has_photo,c.name AS category_name,l.building,l.room,u.name AS reporter_name,a.name AS assignee_name,e.asset_tag,e.name AS equipment_name FROM reports r JOIN categories c ON c.id=r.category_id JOIN locations l ON l.id=r.location_id JOIN users u ON u.id=r.reporter_id LEFT JOIN users a ON a.id=r.assignee_id LEFT JOIN equipment e ON e.id=r.equipment_id`;
export function visibility(user) {
  if (user.role === 'coordinator') return { sql: '1=1', params: [] };
  if (user.role === 'maintenance')
    return { sql: '(r.assignee_id=? OR r.reporter_id=?)', params: [user.id, user.id] };
  return { sql: 'r.reporter_id=?', params: [user.id] };
}
export async function getReport(id, user, db = pool, lock = false) {
  if (lock) {
    // Lock only the mutable report row. Joined catalog tables remain read-only.
    const [locked] = await db.execute('SELECT * FROM reports WHERE id=? FOR UPDATE', [id]);
    if (!locked[0] || !canReadReport(user, locked[0]))
      throw new HttpError(404, 'Report not found.');
  }
  const [rows] = await db.execute(`${reportSelect} WHERE r.id=?`, [id]);
  if (!rows[0] || !canReadReport(user, rows[0])) throw new HttpError(404, 'Report not found.');
  return rows[0];
}
