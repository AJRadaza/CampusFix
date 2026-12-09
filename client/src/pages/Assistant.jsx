import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, MessageCircle, Sparkles } from 'lucide-react';
import { ErrorMessage, Field, Loading, PageHeader, StatusBadge } from '../components/UI';
import { api, formatDate } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const summaryLabels = {
  reporter: 'Summarize my reports',
  maintenance: 'Summarize my assigned work',
  coordinator: 'Summarize the campus queue',
};

function Answer({ result }) {
  const { facts, explanation, source, checkedAt } = result;
  return (
    <article className="panel assistant-answer" aria-label="Assistant answer">
      <div className="assistant-answer-heading">
        <h2>{facts.reference || facts.scopeLabel}</h2>
        {facts.status && <StatusBadge status={facts.status} />}
      </div>
      <p className="muted assistant-source">
        {source === 'gemini' ? 'Gemini explanation' : 'CampusFix guidance'} · Checked{' '}
        {formatDate(checkedAt)}
      </p>
      <p>{explanation}</p>
      {facts.counts && (
        <dl className="details-list">
          <div>
            <dt>Total reports</dt>
            <dd>{facts.total}</dd>
          </div>
          {facts.scopeLabel === 'Campus queue' && (
            <div>
              <dt>Waiting for or under review</dt>
              <dd>{facts.awaitingReview}</dd>
            </div>
          )}
          {facts.counts.map(({ status, count }) => (
            <div key={status}>
              <dt>{status}</dt>
              <dd>{count}</dd>
            </div>
          ))}
        </dl>
      )}
      {facts.id && (
        <>
          <dl className="details-list">
            <div>
              <dt>Last updated</dt>
              <dd>{formatDate(facts.updatedAt)}</dd>
            </div>
            <div>
              <dt>Available status changes</dt>
              <dd>{facts.allowedActions.join(', ') || 'None for your role'}</dd>
            </div>
          </dl>
          <Link className="button secondary" to={`/app/reports/${facts.id}`}>
            Open report <ArrowUpRight size={17} />
          </Link>
        </>
      )}
      {!facts.id && (
        <Link className="button secondary" to="/app/reports">
          View reports <ArrowUpRight size={17} />
        </Link>
      )}
    </article>
  );
}

function AssistantWorkspace({ initialReportId }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [reportId, setReportId] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const query = initialReportId ? `?reportId=${encodeURIComponent(initialReportId)}` : '';
    api(`/assistant${query}`, { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        setData(response);
        setReportId(response.reports[0]?.id || '');
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [initialReportId]);

  async function ask(question) {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult(
        await api('/assistant', {
          method: 'POST',
          body: question === 'summary' ? { question } : { question, reportId },
        }),
      );
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="CampusFix Assistant"
        description="Check progress and see what you can do next."
      />
      <div className="assistant-workspace">
        <section className="panel assistant-questions" aria-labelledby="assistant-pick">
          <h2 id="assistant-pick">
            <MessageCircle size={20} /> Ask a question
          </h2>
          {!data && !error && <Loading />}
          {data && (
            <>
              <Field label="Report">
                <select
                  value={reportId}
                  disabled={busy || !data.reports.length}
                  onChange={(event) => {
                    setReportId(event.target.value);
                    setResult(null);
                    setError('');
                  }}
                >
                  {!data.reports.length && <option value="">No reports available</option>}
                  {data.reports.map((report) => (
                    <option key={report.id} value={report.id}>
                      {report.reference} · {report.status}
                    </option>
                  ))}
                </select>
              </Field>
              <p className="muted">Showing recent reports. Open an older report to ask about it.</p>
              <div className="assistant-actions">
                <button
                  className="button primary"
                  disabled={busy || !reportId}
                  onClick={() => void ask('status')}
                >
                  What’s the current status?
                </button>
                <button
                  className="button secondary"
                  disabled={busy || !reportId}
                  onClick={() => void ask('next')}
                >
                  What can I do next?
                </button>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => void ask('summary')}
                >
                  {summaryLabels[user.role]}
                </button>
              </div>
              {data.geminiDemo && (
                <p className="muted assistant-disclosure">
                  <Sparkles size={16} aria-hidden="true" />
                  Gemini can explain approved fictional demo reports using their status and workflow
                  steps.
                </p>
              )}
            </>
          )}
          <ErrorMessage message={error} />
        </section>
        <section aria-live="polite" aria-busy={busy}>
          {busy && <Loading />}
          {result && <Answer result={result} />}
        </section>
      </div>
    </>
  );
}

export default function Assistant() {
  const [search] = useSearchParams();
  const reportId = search.get('report') || '';
  return <AssistantWorkspace key={reportId} initialReportId={reportId} />;
}
