import { Router } from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { pool, transaction } from '../config/database.js';
import { env } from '../config/env.js';
import { authenticate, hashToken } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { audit } from '../repositories/audit.js';
import { sendPasswordReset } from '../services/mail.js';
import { avatarsRouter } from './avatars.js';
export const authRouter = Router();
authRouter.use('/avatar', authenticate, avatarsRouter);
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many attempts. Please wait 15 minutes and try again.' },
});
const email = z.string().trim().toLowerCase().email().max(190);
const password = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .max(72, 'Use at most 72 characters.')
  .refine((s) => Buffer.byteLength(s, 'utf8') <= 72, 'Use at most 72 UTF-8 bytes.');
const safeUser = (row) => ({ id: row.id, name: row.name, email: row.email, role: row.role_id });
async function createSession(user, db = pool) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + env.sessionHours * 3600000);
  await db.execute('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)', [
    hashToken(token),
    user.id,
    expiresAt,
  ]);
  return { token, expiresAt: expiresAt.toISOString(), user: safeUser(user) };
}
authRouter.post('/register', limiter, async (req, res) => {
  const input = z
    .object({ name: z.string().trim().min(2).max(100), email, password, consent: z.literal(true) })
    .strict()
    .parse(req.body);
  const passwordHash = await bcrypt.hash(input.password, 12);
  const result = await transaction(async (db) => {
    const id = randomUUID();
    await db.execute('INSERT INTO users (id,name,email,password_hash) VALUES (?,?,?,?)', [
      id,
      input.name,
      input.email,
      passwordHash,
    ]);
    await audit(id, 'auth.register', 'user', id, null, db);
    return createSession({ id, ...input, role_id: 'reporter' }, db);
  });
  res.status(201).json(result);
});
authRouter.post('/login', limiter, async (req, res) => {
  const input = z.object({ email, password: z.string().min(1).max(200) }).parse(req.body);
  const [rows] = await pool.execute('SELECT * FROM users WHERE email=? AND active=TRUE', [
    input.email,
  ]);
  const user = rows[0];
  // A fixed dummy hash avoids a fast path that reveals whether an account exists.
  const match = await bcrypt.compare(
    input.password,
    user?.password_hash || '$2b$12$C6UzMDM.H6dfI/f/IKcEe.1T7V2nQOUPFzqvKTddIvtfpP5O1Kiae',
  );
  if (!user || !match) {
    await audit(null, 'auth.login_failed', 'auth');
    throw new HttpError(401, 'Email or password is incorrect.');
  }
  const result = await transaction(async (db) => {
    // Recheck access after bcrypt and serialize session creation with role changes.
    const [[current]] = await db.execute(
      'SELECT id,name,email,role_id FROM users WHERE id=? AND password_hash=? AND active=TRUE FOR SHARE',
      [user.id, user.password_hash],
    );
    if (!current) throw new HttpError(401, 'Email or password is incorrect.');
    await audit(current.id, 'auth.login', 'user', current.id, null, db);
    return createSession(current, db);
  });
  res.json(result);
});
authRouter.get('/me', authenticate, async (req, res) => res.json({ user: req.user }));
authRouter.post('/logout', authenticate, async (req, res) => {
  await transaction(async (db) => {
    await db.execute('DELETE FROM sessions WHERE token_hash=?', [req.tokenHash]);
    await audit(req.user.id, 'auth.logout', 'user', req.user.id, null, db);
  });
  res.status(204).end();
});
authRouter.post('/forgot-password', limiter, async (req, res) => {
  const input = z.object({ email }).parse(req.body);
  const [rows] = await pool.execute('SELECT id,email FROM users WHERE email=? AND active=TRUE', [
    input.email,
  ]);
  if (rows[0]) {
    const token = randomBytes(32).toString('hex');
    await pool.execute(
      'INSERT INTO password_resets (token_hash,user_id,expires_at) VALUES (?,?,?)',
      [hashToken(token), rows[0].id, new Date(Date.now() + 20 * 60000)],
    );
    try {
      await sendPasswordReset(rows[0].email, token);
      await audit(rows[0].id, 'auth.reset_requested', 'user', rows[0].id);
    } catch {
      await pool.execute('DELETE FROM password_resets WHERE token_hash=?', [hashToken(token)]);
      await audit(null, 'auth.reset_delivery_failed', 'auth');
    }
  }
  res.json({
    message:
      'If an active account matches that email, a reset link will be sent. Contact the coordinator if it does not arrive.',
  });
});
authRouter.post('/reset-password', limiter, async (req, res) => {
  const input = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), password }).parse(req.body);
  const passwordHash = await bcrypt.hash(input.password, 12);
  await transaction(async (db) => {
    const [rows] = await db.execute(
      'SELECT * FROM password_resets WHERE token_hash=? AND used_at IS NULL AND expires_at>UTC_TIMESTAMP() FOR UPDATE',
      [hashToken(input.token)],
    );
    const reset = rows[0];
    if (!reset)
      throw new HttpError(
        400,
        'That reset link has expired or has already been used. Request a new link.',
      );
    await db.execute('UPDATE users SET password_hash=? WHERE id=?', [passwordHash, reset.user_id]);
    await db.execute(
      'UPDATE password_resets SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND used_at IS NULL',
      [reset.user_id],
    );
    await db.execute('DELETE FROM sessions WHERE user_id=?', [reset.user_id]);
    await audit(reset.user_id, 'auth.password_reset', 'user', reset.user_id, null, db);
  });
  res.json({ message: 'Password updated. Sign in with your new password.' });
});
authRouter.patch('/profile', authenticate, async (req, res) => {
  const input = z
    .object({ name: z.string().trim().min(2).max(100) })
    .strict()
    .parse(req.body);
  await transaction(async (db) => {
    await db.execute('UPDATE users SET name=? WHERE id=?', [input.name, req.user.id]);
    await audit(req.user.id, 'user.profile_update', 'user', req.user.id, null, db);
  });
  res.json({ user: { ...req.user, name: input.name } });
});
