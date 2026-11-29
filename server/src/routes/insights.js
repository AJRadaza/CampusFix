import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../config/database.js';
import { allowRoles } from '../middleware/auth.js';
import { audit } from '../repositories/audit.js';
import { visibility } from '../repositories/reports.js';
export const insightsRouter = Router();
insightsRouter.get('/summary', async (req, res) => {
  const scoped = visibility(req.user);
  const [counts] = await pool.execute(
    `SELECT r.status,COUNT(*) AS count FROM reports r WHERE ${scoped.sql} GROUP BY r.status`,
    scoped.params,
  );
  const [categories] = await pool.execute(
    `SELECT c.name,COUNT(*) AS count FROM reports r JOIN categories c ON c.id=r.category_id WHERE ${scoped.sql} GROUP BY c.name`,
    scoped.params,
  );
  const [weeks] = await pool.execute(
    `SELECT DATE_FORMAT(r.created_at,'%x-W%v') AS week,COUNT(*) AS count FROM reports r WHERE ${scoped.sql} AND r.created_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 8 WEEK) GROUP BY week ORDER BY week`,
    scoped.params,
  );
  const [average] = await pool.execute(
    `SELECT ROUND(AVG(TIMESTAMPDIFF(HOUR,r.created_at,h.closed_at)),1) AS hours FROM reports r JOIN (SELECT report_id,MAX(created_at) AS closed_at FROM status_history WHERE to_status='Closed' GROUP BY report_id) h ON h.report_id=r.id WHERE ${scoped.sql} AND r.status='Closed'`,
    scoped.params,
  );
  await audit(req.user.id, 'report.summary_access', 'report');
  res.json({ counts, categories, weeks, averageHours: average[0].hours });
});
insightsRouter.get('/export', allowRoles('coordinator'), async (req, res) => {
  const [rows] = await pool.query(
    'SELECT r.reference,r.title,c.name AS category,l.building,l.room,r.priority,r.status,r.created_at,r.updated_at FROM reports r JOIN categories c ON c.id=r.category_id JOIN locations l ON l.id=r.location_id ORDER BY r.created_at DESC LIMIT 10000',
  );
  const columns = [
    'reference',
    'title',
    'category',
    'building',
    'room',
    'priority',
    'status',
    'created_at',
    'updated_at',
  ];
  // Prefix spreadsheet formula markers before quoting CSV cells.
  const cell = (value) => {
    let s = String(value ?? '');
    if (/^[\s]*[=+@-]/.test(s)) s = `'${s}`;
    return `"${s.replaceAll('"', '""')}"`;
  };
  const csv = [
    columns.join(','),
    ...rows.map((row) => columns.map((key) => cell(row[key])).join(',')),
  ].join('\r\n');
  await audit(req.user.id, 'report.export', 'report', null, { rows: rows.length });
  res
    .set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="campusfix-reports.csv"',
    })
    .send(csv);
});
insightsRouter.get('/audit', allowRoles('coordinator'), async (req, res) => {
  const filter = z
    .object({ page: z.coerce.number().int().min(1).max(10000).default(1) })
    .parse(req.query);
  await audit(req.user.id, 'audit.access', 'audit');
  const [entries] = await pool.query(
    `SELECT a.id,a.action,a.entity_type,a.entity_id,a.created_at,u.name AS actor_name FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC,a.id DESC LIMIT 50 OFFSET ${(filter.page - 1) * 50}`,
  );
  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM audit_logs');
  res.json({ entries, total, page: filter.page });
});
insightsRouter.get('/notifications', async (req, res) => {
  const [notifications] = await pool.execute(
    'SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 100',
    [req.user.id],
  );
  res.json({ notifications });
});
insightsRouter.patch('/notifications/read', async (req, res) => {
  await pool.execute(
    'UPDATE notifications SET read_at=UTC_TIMESTAMP() WHERE user_id=? AND read_at IS NULL',
    [req.user.id],
  );
  res.status(204).end();
});
