import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { pool, transaction } from '../config/database.js';
import { allowRoles } from '../middleware/auth.js';
import { audit } from '../repositories/audit.js';
export const catalogRouter = Router();
catalogRouter.get('/catalog', async (req, res) => {
  const [[categories], [locations]] = await Promise.all([
    pool.query('SELECT * FROM categories ORDER BY name'),
    pool.query('SELECT * FROM locations ORDER BY building,room'),
  ]);
  res.json({ categories, locations });
});
catalogRouter.get('/staff', allowRoles('coordinator'), async (req, res) => {
  const [users] = await pool.query(
    'SELECT id,name,role_id AS role,active FROM users ORDER BY name',
  );
  await audit(req.user.id, 'user.directory_access', 'user');
  res.json({ users });
});
catalogRouter.get('/equipment', async (req, res) => {
  const [equipment] = await pool.query(
    'SELECT e.*,c.name AS category_name,l.building,l.room FROM equipment e JOIN categories c ON c.id=e.category_id JOIN locations l ON l.id=e.location_id ORDER BY e.asset_tag',
  );
  await audit(req.user.id, 'equipment.list_access', 'equipment');
  res.json({ equipment });
});
catalogRouter.get(
  '/equipment/:id/history',
  allowRoles('coordinator', 'maintenance'),
  async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const [history] = await pool.execute(
      'SELECT r.reference,r.title,r.status,h.to_status,h.note,h.created_at FROM reports r JOIN status_history h ON h.report_id=r.id WHERE r.equipment_id=? ORDER BY h.created_at DESC LIMIT 100',
      [id],
    );
    await audit(req.user.id, 'equipment.history_access', 'equipment', id);
    res.json({ history });
  },
);
catalogRouter.post('/equipment', allowRoles('coordinator'), async (req, res) => {
  const input = z
    .object({
      assetTag: z.string().trim().min(2).max(50),
      name: z.string().trim().min(2).max(100),
      categoryId: z.enum(['electrical', 'mechanical', 'ict', 'civil-sanitary']),
      locationId: z.string().uuid(),
      condition: z
        .enum(['Operational', 'Needs attention', 'Out of service'])
        .default('Operational'),
    })
    .strict()
    .parse(req.body);
  const id = randomUUID();
  await transaction(async (db) => {
    await db.execute(
      'INSERT INTO equipment (id,asset_tag,name,category_id,location_id,condition_label) VALUES (?,?,?,?,?,?)',
      [id, input.assetTag, input.name, input.categoryId, input.locationId, input.condition],
    );
    await audit(req.user.id, 'equipment.create', 'equipment', id, null, db);
  });
  res.status(201).json({ id });
});
