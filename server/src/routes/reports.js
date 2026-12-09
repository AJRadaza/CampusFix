import { Router } from 'express';
import { randomUUID, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { pool, transaction } from '../config/database.js';
import { allowRoles } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { audit } from '../repositories/audit.js';
import { getReport, reportSelect, visibility } from '../repositories/reports.js';
import { validateTransition } from '../services/workflow.js';
import { preparePhoto, savePhoto } from '../services/photos.js';
import { recordEvent } from '../services/report-events.js';
export const reportsRouter = Router();
const uuid = z.string().uuid();
const fields = z.object({
  title: z.string().trim().min(5).max(150),
  description: z.string().trim().min(15).max(4000),
  categoryId: z.enum(['electrical', 'mechanical', 'ict', 'civil-sanitary']),
  locationId: uuid,
  equipmentId: uuid.nullable().optional(),
  photo: z.string().max(2_850_000).optional(),
});
import { statuses, statusGroups } from '../../../shared/workflow.js';
reportsRouter.get('/', async (req, res) => {
  const filter = z
    .object({
      search: z.string().max(150).default(''),
      status: z.enum([...statuses, ...Object.keys(statusGroups)]).optional(),
      category: z.string().max(24).optional(),
      page: z.coerce.number().int().min(1).max(10000).default(1),
    })
    .parse(req.query);
  const scoped = visibility(req.user);
  const where = [scoped.sql];
  const params = [...scoped.params];
  if (filter.search) {
    where.push('(r.title LIKE ? OR r.reference LIKE ? OR l.building LIKE ?)');
    params.push(...Array(3).fill(`%${filter.search}%`));
  }
  if (statusGroups[filter.status]) {
    const group = statusGroups[filter.status];
    where.push(`r.status IN (${group.map(() => '?').join(',')})`);
    params.push(...group);
  } else if (filter.status) {
    where.push('r.status=?');
    params.push(filter.status);
  }
  if (filter.category) {
    where.push('r.category_id=?');
    params.push(filter.category);
  }
  const clause = where.join(' AND ');
  const [count] = await pool.execute(
    `SELECT COUNT(*) AS total FROM reports r JOIN locations l ON l.id=r.location_id WHERE ${clause}`,
    params,
  );
  const [reports] = await pool.execute(
    `${reportSelect} WHERE ${clause} ORDER BY r.created_at DESC,r.id DESC LIMIT 20 OFFSET ${(filter.page - 1) * 20}`,
    params,
  );
  await audit(req.user.id, 'report.list_access', 'report', null, { count: reports.length });
  res.json({ reports, total: count[0].total, page: filter.page, pageSize: 20 });
});
reportsRouter.post('/', allowRoles('reporter', 'coordinator'), async (req, res) => {
  const input = fields
    .extend({ reporterId: uuid.optional(), assisted: z.boolean().default(false) })
    .strict()
    .parse(req.body);
  if (req.user.role !== 'coordinator' && (input.reporterId || input.assisted))
    throw new HttpError(403, 'Only coordinators can submit assisted reports.');
  if (input.assisted && !input.reporterId)
    throw new HttpError(400, 'Select the reporter you are assisting.');
  const photo = await preparePhoto(input.photo);
  const result = await transaction(async (db) => {
    const reporterId =
      req.user.role === 'coordinator' && input.assisted ? input.reporterId : req.user.id;
    const [users] = await db.execute('SELECT id FROM users WHERE id=? AND active=TRUE', [
      reporterId,
    ]);
    if (!users.length) throw new HttpError(400, 'Select an active reporter.');
    await validateReferences(db, input);
    const report = {
      id: randomUUID(),
      reference: `CF-${randomBytes(5).toString('hex').toUpperCase()}`,
      reporter_id: reporterId,
    };
    await db.execute(
      'INSERT INTO reports (id,reference,reporter_id,created_by,category_id,location_id,equipment_id,title,description,assisted) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [
        report.id,
        report.reference,
        reporterId,
        req.user.id,
        input.categoryId,
        input.locationId,
        input.equipmentId || null,
        input.title,
        input.description,
        input.assisted,
      ],
    );
    await savePhoto(db, report.id, photo);
    await recordEvent(
      db,
      req.user,
      report,
      null,
      'Submitted',
      input.assisted ? 'Submitted with staff assistance.' : 'Report submitted.',
      { action: 'report.create' },
    );
    return report;
  });
  res.status(201).json(result);
});
reportsRouter.get('/:id/photo', async (req, res) => {
  const id = uuid.parse(req.params.id);
  await getReport(id, req.user);
  const [rows] = await pool.execute('SELECT image_data FROM report_photos WHERE report_id=?', [id]);
  if (!rows[0]) throw new HttpError(404, 'No photo is attached.');
  await audit(req.user.id, 'report.photo_access', 'report', id);
  res.type('image/jpeg').send(rows[0].image_data);
});
reportsRouter.get('/:id/history/:eventId/photo', async (req, res) => {
  const id = uuid.parse(req.params.id);
  const eventId = uuid.parse(req.params.eventId);
  const scope = visibility(req.user);
  const [[photo]] = await pool.execute(
    `SELECT p.image_data FROM report_progress_photos p
     JOIN status_history h ON h.id=p.event_id JOIN reports r ON r.id=h.report_id
     WHERE r.id=? AND h.id=? AND ${scope.sql}`,
    [id, eventId, ...scope.params],
  );
  if (!photo) throw new HttpError(404, 'Progress photo not found.');
  await audit(req.user.id, 'report.progress_photo_access', 'report', id, { eventId });
  res.type('image/jpeg').send(photo.image_data);
});
reportsRouter.get('/:id', async (req, res) => {
  const id = uuid.parse(req.params.id);
  const report = await getReport(id, req.user);
  const [history] = await pool.execute(
    `SELECT h.*,u.name AS actor_name,
      EXISTS (SELECT 1 FROM report_progress_photos p WHERE p.event_id=h.id) AS has_photo
     FROM status_history h JOIN users u ON u.id=h.actor_id
     WHERE h.report_id=? ORDER BY h.event_order`,
    [id],
  );
  await audit(req.user.id, 'report.record_access', 'report', id);
  res.json({ report, history });
});
reportsRouter.patch('/:id', async (req, res) => {
  const id = uuid.parse(req.params.id);
  const input = fields.extend({ version: z.number().int().positive() }).strict().parse(req.body);
  const photo = await preparePhoto(input.photo);
  await transaction(async (db) => {
    const report = await getReport(id, req.user, db, true);
    if (
      report.reporter_id !== req.user.id ||
      !['Submitted', 'Needs Information'].includes(report.status)
    )
      throw new HttpError(
        403,
        'You can edit your own reports while submitted or needing information.',
      );
    if (report.version !== input.version)
      throw new HttpError(409, 'This report changed. Refresh the page and try again.');
    await validateReferences(db, input);
    await db.execute(
      'UPDATE reports SET title=?,description=?,category_id=?,location_id=?,equipment_id=?,version=version+1 WHERE id=?',
      [
        input.title,
        input.description,
        input.categoryId,
        input.locationId,
        input.equipmentId || null,
        id,
      ],
    );
    await savePhoto(db, id, photo);
    await audit(req.user.id, 'report.update', 'report', id, null, db);
  });
  res.json({ message: 'Report updated.' });
});
reportsRouter.post('/:id/transitions', async (req, res) => {
  const id = uuid.parse(req.params.id);
  const input = z
    .object({
      status: z.enum(statuses),
      note: z.string().trim().max(2000).default(''),
      photo: fields.shape.photo.refine((value) => value === undefined || value.length > 0),
      assigneeId: uuid.optional(),
      priority: z.enum(['Low', 'Normal', 'High']).optional(),
      version: z.number().int().positive(),
    })
    .strict()
    .parse(req.body);
  if (input.photo && (req.user.role !== 'maintenance' || input.status !== 'In Progress')) {
    throw new HttpError(
      403,
      'Photos can be added by assigned maintenance staff to progress updates.',
    );
  }
  const photo = await preparePhoto(input.photo);
  await transaction(async (db) => {
    const report = await getReport(id, req.user, db, true);
    if (report.version !== input.version)
      throw new HttpError(409, 'This report changed. Refresh the page and try again.');
    const role =
      report.reporter_id === req.user.id && ['Cancelled', 'Submitted'].includes(input.status)
        ? 'reporter'
        : req.user.role;
    if (role === 'maintenance' && report.assignee_id !== req.user.id)
      throw new HttpError(403, 'Only the assigned maintenance person can update this work.');
    if (photo && report.status !== 'In Progress') {
      throw new HttpError(409, 'Start work before adding a progress photo.');
    }
    validateTransition(role, report, input.status, input.assigneeId, input.note, {
      hasPhoto: Boolean(photo),
    });
    if (role !== 'coordinator' && (input.assigneeId || input.priority))
      throw new HttpError(403, 'Only coordinators can set assignment and priority.');
    if (input.assigneeId) {
      const [staff] = await db.execute(
        "SELECT id FROM users WHERE id=? AND role_id='maintenance' AND active=TRUE FOR SHARE",
        [input.assigneeId],
      );
      if (!staff.length) throw new HttpError(400, 'Select active maintenance personnel.');
    }
    const assignee = input.assigneeId || report.assignee_id;
    await db.execute(
      'UPDATE reports SET status=?,assignee_id=?,priority=?,version=version+1 WHERE id=?',
      [input.status, assignee, input.priority || report.priority, id],
    );
    await recordEvent(
      db,
      req.user,
      { ...report, assignee_id: assignee },
      report.status,
      input.status,
      input.note || 'Progress photo added.',
      photo ? { action: 'report.progress_photo_added', photo } : {},
    );
    if (input.status === 'Closed' && report.equipment_id)
      await db.execute("UPDATE equipment SET condition_label='Operational' WHERE id=?", [
        report.equipment_id,
      ]);
  });
  res.json({
    message: photo ? 'Progress photo added.' : `Report moved to ${input.status.toLowerCase()}.`,
  });
});
async function validateReferences(db, input) {
  const [locations] = await db.execute('SELECT id FROM locations WHERE id=?', [input.locationId]);
  if (!locations.length) throw new HttpError(400, 'Select a valid campus location.');
  if (input.equipmentId) {
    const [equipment] = await db.execute(
      'SELECT id FROM equipment WHERE id=? AND category_id=? AND location_id=?',
      [input.equipmentId, input.categoryId, input.locationId],
    );
    if (!equipment.length)
      throw new HttpError(400, 'Choose equipment matching the category and location.');
  }
}
