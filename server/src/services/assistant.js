import { z } from 'zod';
import { statuses, transitions } from '../../../shared/workflow.js';
import { env } from '../config/env.js';

const stages = {
  Submitted: 'Your report is waiting for a coordinator to review it.',
  'Under Review':
    'A coordinator is checking the report and may request more information or assign the work.',
  'Needs Information':
    'Open the report timeline. If you filed the report, you can update it and resubmit for review.',
  Assigned: 'The report has been assigned to maintenance.',
  'In Progress': 'Maintenance has started work on the report.',
  Resolved: 'Maintenance marked the work complete. A coordinator can verify and close the report.',
  Closed: 'The coordinator verified and closed the report.',
  Rejected:
    'The coordinator rejected the report. Open the timeline to see any recorded explanation.',
  Cancelled: 'This report was cancelled and is no longer in the work queue.',
};

export function explainStage(status) {
  return stages[status];
}

export const demoAccountIds = idSet(process.env.GEMINI_DEMO_ACCOUNT_IDS);
export const demoReportIds = idSet(process.env.GEMINI_DEMO_REPORT_IDS);
const key = process.env.GEMINI_API_KEY?.trim();
const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const answerSchema = z.object({ explanation: z.string().trim().min(1).max(700) }).strict();

// The deployment runs one API replica. This extra cap bounds provider traffic
// across signed-in accounts. The provider's project quota remains independent.
let hourStartedAt = 0;
let callsThisHour = 0;

function idSet(variable) {
  return new Set(
    (variable || '')
      .split(',')
      .map((id) => id.trim())
      .filter((id) => z.uuid().safeParse(id).success),
  );
}

export function reportContext({ status, own, assigned }, role, question) {
  const mayAct = role !== 'maintenance' || assigned;
  const allowedActions = new Set(mayAct ? transitions[role]?.[status] : []);
  if (own) {
    for (const action of transitions.reporter[status] || []) allowedActions.add(action);
  }
  return {
    question,
    status: z.enum(statuses).parse(status),
    meaning: stages[status],
    allowedActions: [...allowedActions],
  };
}

export async function askGemini(context, userId, demoOnly) {
  if (!key || !demoOnly || !demoAccountIds.has(userId) || !/^gemini-[a-z0-9.-]+$/.test(model)) {
    return null;
  }
  const now = Date.now();
  if (now - hourStartedAt >= 3_600_000) {
    hourStartedAt = now;
    callsThisHour = 0;
  }
  if (callsThisHour >= 40) return null;
  callsThisHour++;
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(7000),
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: 'You are the CampusFix maintenance assistant. Use the supplied fictional report facts to answer in plain English in at most two short sentences. Describe the current status or authorized next steps. For a queue summary, describe the supplied status counts. Use the supplied workflow meaning. Do not infer a cause, promise a completion date, guess missing facts, add links, or claim that you changed anything.',
              },
            ],
          },
          contents: [{ role: 'user', parts: [{ text: JSON.stringify(context) }] }],
          generationConfig: {
            maxOutputTokens: 400,
            thinkingConfig: { thinkingLevel: 'minimal' },
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: { explanation: { type: 'STRING' } },
              required: ['explanation'],
            },
          },
        }),
      },
    );
    if (!response.ok) {
      console.warn({ event: 'assistant.provider_unavailable', status: response.status });
      return null;
    }
    const result = await response.json();
    const candidate = result.candidates?.[0];
    if (candidate?.finishReason !== 'STOP') return null;
    const generated = candidate.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text)
      .join('');
    return answerSchema.parse(JSON.parse(generated)).explanation;
  } catch {
    console.warn({ event: 'assistant.provider_response_failed' });
    return null;
  }
}

export const geminiConfigured = Boolean(key && demoAccountIds.size && demoReportIds.size);
if (!env.production && process.env.NODE_ENV !== 'test' && key && !geminiConfigured) {
  console.warn('Gemini requires explicit fictional demo account and report IDs.');
}
