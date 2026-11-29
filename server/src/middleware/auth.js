import { createHash } from 'node:crypto';
import { pool } from '../config/database.js';
import { HttpError } from './errors.js';
export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
export async function authenticate(req, res, next) {
  const token = req.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token) throw new HttpError(401, 'Please sign in to continue.');
  const [rows] = await pool.execute(
    'SELECT u.id,u.name,u.email,u.role_id AS role,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() AND u.active=TRUE',
    [hashToken(token)],
  );
  if (!rows[0]) throw new HttpError(401, 'Your session has expired. Please sign in again.');
  req.user = rows[0];
  req.tokenHash = hashToken(token);
  next();
}
export const allowRoles =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role))
      throw new HttpError(403, 'You do not have permission to use this feature.');
    next();
  };
