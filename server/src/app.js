import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { env } from './config/env.js';
import { pool } from './config/database.js';
import { authenticate } from './middleware/auth.js';
import { errorHandler, HttpError } from './middleware/errors.js';
import { authRouter } from './routes/auth.js';
import { reportsRouter } from './routes/reports.js';
import { staffAccountsRouter } from './routes/staff-accounts.js';
import { catalogRouter } from './routes/catalog.js';
import { insightsRouter } from './routes/insights.js';
import { assistantRouter } from './routes/assistant.js';
import { verificationRouter } from './routes/verification.js';
export const app = express();
app.disable('x-powered-by');
if (env.production) app.set('trust proxy', 1);
app.use((req, res, next) => {
  req.id = randomUUID();
  res.set('X-Request-ID', req.id);
  next();
});
app.use(helmet({ strictTransportSecurity: false }));
const origins = new Set([env.frontendUrl, ...(!env.production ? ['http://127.0.0.1:5173'] : [])]);
app.use(
  cors({
    origin(origin, done) {
      if (!origin || origins.has(origin)) return done(null, true);
      done(new HttpError(403, 'This origin is not allowed.'));
    },
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);
app.use(express.json({ limit: '3mb' }));
app.use(
  '/api',
  rateLimit({
    windowMs: 60000,
    limit: 240,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many requests. Please try again shortly.' },
  }),
);
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch {
    res
      .status(503)
      .json({ status: 'unavailable', message: 'The database is temporarily unavailable.' });
  }
});
app.use('/api/auth', authRouter);
app.use('/api/verify', verificationRouter);
app.use('/api', authenticate);
app.use('/api/reports', reportsRouter);
app.use('/api/assistant', assistantRouter);
app.use('/api/staff/accounts', staffAccountsRouter);
app.use('/api', catalogRouter, insightsRouter);
app.use((req, res) => res.status(404).json({ message: 'That endpoint was not found.' }));
app.use(errorHandler);
