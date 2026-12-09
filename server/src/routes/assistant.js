import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { pool } from '../config/database.js';
import { HttpError } from '../middleware/errors.js';
import { audit } from '../repositories/audit.js';
import { visibility } from '../repositories/reports.js';
import {
  askGemini,
  demoAccountIds,
  demoReportIds,
  explainStage,
  geminiConfigured,
  reportContext,
} from '../services/assistant.js';
import { statuses } from '../../../shared/workflow.js';

export const assistantRouter = Router();
const question = z.discriminatedUnion('question', [
  z.strictObject({ question: z.literal('summary') }),
  z.strictObject({ question: z.literal('status'), reportId: z.uuid() }),
  z.strictObject({ question: z.literal('next'), reportId: z.uuid() }),
]);
const limitAnswers = rateLimit({
  windowMs: 60_000,
  limit: 10,
  keyGenerator: (req) => req.user.id,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'You’ve asked several questions. Try again in a minute.' },
});

assistantRouter.get('/', async (req, res) => {
  const { reportId } = z.strictObject({ reportId: z.uuid().optional() }).parse(req.query);
  const scope = visibility(req.user);
  const [reports] = await pool.execute(
    `SELECT r.id,r.reference,r.status FROM reports r WHERE ${scope.sql}
     ORDER BY (r.id=?) DESC,r.updated_at DESC,r.id DESC LIMIT 20`,
    [...scope.params, reportId || null],
  );
  res.json({ reports, geminiDemo: geminiConfigured && demoAccountIds.has(req.user.id) });
});

async function getSummary(user) {
  const scope =
    user.role === 'maintenance' ? { sql: 'r.assignee_id=?', params: [user.id] } : visibility(user);
  const ids = [...demoReportIds];
  const demoCount = ids.length ? `SUM(r.id IN (${ids.map(() => '?').join(',')}))` : '0';
  const [rows] = await pool.execute(
    `SELECT r.status,COUNT(*) AS count,${demoCount} AS demoCount FROM reports r
     WHERE ${scope.sql} GROUP BY r.status`,
    [...ids, ...scope.params],
  );
  const counts = statuses.flatMap((status) => {
    const row = rows.find((item) => item.status === status);
    return row ? [{ status, count: Number(row.count) }] : [];
  });
  const total = counts.reduce((sum, { count }) => sum + count, 0);
  const awaitingReview = counts
    .filter(({ status }) => ['Submitted', 'Under Review'].includes(status))
    .reduce((sum, { count }) => sum + count, 0);
  const scopeLabel = {
    reporter: 'My reports',
    maintenance: 'Assigned work',
    coordinator: 'Campus queue',
  }[user.role];
  return {
    facts: { scopeLabel, counts, total, awaitingReview },
    context: { question: 'summary', counts, total, awaitingReview },
    demoOnly: rows.length > 0 && rows.every((row) => Number(row.count) === Number(row.demoCount)),
    fallback:
      total === 0
        ? 'There are no reports in this view.'
        : 'Here is the current breakdown by status.',
  };
}

async function getReportAnswer(user, { reportId, question: topic }) {
  const scope = visibility(user);
  const [[report]] = await pool.execute(
    `SELECT r.id,r.reference,r.status,r.updated_at,r.reporter_id,r.assignee_id FROM reports r
     WHERE r.id=? AND ${scope.sql}`,
    [reportId, ...scope.params],
  );
  if (!report) throw new HttpError(404, 'Report not found.');
  const context = reportContext(
    {
      status: report.status,
      own: report.reporter_id === user.id,
      assigned: report.assignee_id === user.id,
    },
    user.role,
    topic,
  );
  return {
    facts: {
      id: report.id,
      reference: report.reference,
      status: report.status,
      updatedAt: report.updated_at,
      allowedActions: context.allowedActions,
    },
    context,
    demoOnly: demoReportIds.has(report.id),
    fallback: explainStage(report.status),
  };
}

assistantRouter.post('/', limitAnswers, async (req, res) => {
  const input = question.parse(req.body);
  const result =
    input.question === 'summary'
      ? await getSummary(req.user)
      : await getReportAnswer(req.user, input);
  const checkedAt = new Date().toISOString();
  const generated = await askGemini(result.context, req.user.id, result.demoOnly);
  const source = generated ? 'gemini' : 'campusfix';
  await audit(req.user.id, 'assistant.answer', 'assistant', null, {
    question: input.question,
    source,
  });
  res.json({ facts: result.facts, checkedAt, source, explanation: generated || result.fallback });
});
