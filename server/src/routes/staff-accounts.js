import { Router } from 'express';
import { z } from 'zod';
import { pool, transaction } from '../config/database.js';
import { allowRoles } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { audit } from '../repositories/audit.js';

export const staffAccountsRouter = Router();
staffAccountsRouter.use(allowRoles('coordinator'));

const editableRoles = z.enum(['reporter', 'maintenance']);
const lookupFields = z.strictObject({ email: z.string().trim().toLowerCase().email().max(190) });
const roleFields = z
  .strictObject({ role: editableRoles, expectedRole: editableRoles })
  .refine(({ role, expectedRole }) => role !== expectedRole, {
    message: 'Choose a different role.',
  });

staffAccountsRouter.post('/lookup', async (req, res) => {
  const { email } = lookupFields.parse(req.body);
  const [[account]] = await pool.execute(
    "SELECT id,name,email,role_id AS role FROM users WHERE email=? AND active=TRUE AND role_id IN ('reporter','maintenance')",
    [email],
  );
  if (!account)
    throw new HttpError(404, 'No active Reporter or Maintenance account matches that email.');
  await audit(req.user.id, 'user.role_lookup', 'user', account.id);
  res.json({ account });
});

staffAccountsRouter.patch('/:id/role', async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  const { role, expectedRole } = roleFields.parse(req.body);
  const account = await transaction(async (db) => {
    // Assignments also lock this account before they can select it as maintenance.
    const [[target]] = await db.execute(
      'SELECT id,name,email,role_id AS role,active FROM users WHERE id=? FOR UPDATE',
      [id],
    );
    if (!target?.active) throw new HttpError(404, 'Active account not found.');
    if (!editableRoles.safeParse(target.role).success || id === req.user.id) {
      throw new HttpError(403, 'Coordinator accounts are managed by a database administrator.');
    }
    if (target.role !== expectedRole) {
      throw new HttpError(409, 'This role changed. Find the account again before updating it.');
    }
    if (role === 'reporter') {
      const [[openAssignment]] = await db.execute(
        "SELECT id FROM reports WHERE assignee_id=? AND status NOT IN ('Closed','Cancelled','Rejected') LIMIT 1",
        [id],
      );
      if (openAssignment) {
        throw new HttpError(
          409,
          'Reassign or close this technician’s open reports before removing Maintenance access.',
        );
      }
    }
    await db.execute('UPDATE users SET role_id=? WHERE id=?', [role, id]);
    await db.execute('DELETE FROM sessions WHERE user_id=?', [id]);
    await audit(req.user.id, 'user.role_changed', 'user', id, { from: target.role, to: role }, db);
    return { id: target.id, name: target.name, email: target.email, role };
  });
  res.json({ account, message: 'Role updated. Ask this person to sign in again.' });
});
