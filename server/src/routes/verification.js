import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { pool } from '../config/database.js';
import { HttpError } from '../middleware/errors.js';
export const verificationRouter = Router();
verificationRouter.use(
  rateLimit({ windowMs: 60000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false }),
);
verificationRouter.get('/:id', async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const [rows] = await pool.execute(
    "SELECT r.reference,r.status,c.name AS category,MAX(h.created_at) AS verified_at FROM reports r JOIN categories c ON c.id=r.category_id JOIN status_history h ON h.report_id=r.id AND h.to_status='Closed' WHERE r.id=? AND r.status='Closed' GROUP BY r.id,r.reference,r.status,c.name",
    [id],
  );
  if (!rows[0])
    throw new HttpError(
      404,
      'No verified completion record was found. The repair may still be in progress.',
    );
  // Public verification deliberately omits names, descriptions and precise locations.
  res.json({
    record: rows[0],
    message: 'The coordinator verified and closed this maintenance request.',
  });
});
