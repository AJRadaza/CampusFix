import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { pool, transaction } from '../config/database.js';
import { audit } from '../repositories/audit.js';
import { preparePhoto } from '../services/photos.js';

export const avatarsRouter = Router();
const input = z.strictObject({ photo: z.string().min(1).max(2_850_000).nullable() });
const limitChanges = rateLimit({
  windowMs: 60_000,
  limit: 12,
  keyGenerator: (req) => req.user.id,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Please wait a minute before changing your profile picture again.' },
});

avatarsRouter.get('/', async (req, res) => {
  const [[avatar]] = await pool.execute('SELECT image_data FROM user_avatars WHERE user_id=?', [
    req.user.id,
  ]);
  if (!avatar) return res.status(204).end();
  res.type('image/jpeg').send(avatar.image_data);
});

avatarsRouter.patch('/', limitChanges, async (req, res) => {
  const { photo } = input.parse(req.body);
  const image = await preparePhoto(photo, { maxSize: 256 });
  const userId = req.user.id;
  await transaction(async (db) => {
    if (image) {
      await db.execute(
        'INSERT INTO user_avatars (user_id,image_data) VALUES (?,?) ON DUPLICATE KEY UPDATE image_data=?',
        [userId, image, image],
      );
      await audit(userId, 'user.avatar_saved', 'user', userId, null, db);
    } else {
      const [result] = await db.execute('DELETE FROM user_avatars WHERE user_id=?', [userId]);
      if (result.affectedRows) await audit(userId, 'user.avatar_removed', 'user', userId, null, db);
    }
  });
  res.status(204).end();
});
