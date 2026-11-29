import { useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '../lib/api';
import { useResource } from '../lib/useResource';
import { PageHeader, Loading, ErrorMessage, Empty, StatusBadge } from '../components/UI';
export function Analytics() {
  const { data, error, setError } = useResource('/summary');
  const [downloading, setDownloading] = useState(false);
  async function download() {
    setDownloading(true);
    try {
      const blob = await api('/export', { download: true });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'campusfix-reports.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.message);
    } finally {
      setDownloading(false);
    }
  }
  const total = data?.counts.reduce((n, c) => n + c.count, 0) || 0;
  return (
    <>
      <PageHeader
        title="A clearer picture of campus care."
        description="Live summaries from recorded maintenance activity."
        action={
          <button className="button primary" disabled={downloading} onClick={download}>
            <Download size={18} />
            {downloading ? 'Preparing…' : 'Export reports'}
          </button>
        }
      />
      <ErrorMessage message={error} />
      {!data && !error ? (
        <Loading />
      ) : (
        data && (
          <>
            <div className="stats-grid analytics-stats">
              <div className="stat-card">
                <span>Total reports</span>
                <strong>{total}</strong>
                <small>Across all categories</small>
              </div>
              <div className="stat-card">
                <span>Verified repairs</span>
                <strong>{data.counts.find((s) => s.status === 'Closed')?.count || 0}</strong>
                <small>Coordinator-approved completions</small>
              </div>
              <div className="stat-card">
                <span>Average time to close</span>
                <strong>{data.averageHours == null ? '—' : `${data.averageHours} h`}</strong>
                <small>Elapsed hours for closed reports</small>
              </div>
            </div>
            <div className="analytics-grid">
              <section className="panel chart-panel">
                <h2>Reports by category</h2>
                {data.categories.length ? (
                  data.categories.map((c) => (
                    <div className="chart-row" key={c.name}>
                      <div>
                        <span>{c.name}</span>
                        <strong>{c.count}</strong>
                      </div>
                      <div className="bar-track">
                        <i style={{ width: `${total ? (c.count / total) * 100 : 0}%` }} />
                      </div>
                    </div>
                  ))
                ) : (
                  <Empty />
                )}
              </section>
              <section className="panel chart-panel">
                <h2>Workflow overview</h2>
                {data.counts.map((c) => (
                  <div className="workflow-summary-row" key={c.status}>
                    <StatusBadge status={c.status} />
                    <strong>{c.count}</strong>
                  </div>
                ))}
              </section>
              <section className="panel chart-panel">
                <h2>Weekly submissions</h2>
                <p className="muted small">Last eight weeks · based on the creation date.</p>
                {data.weeks.length ? (
                  data.weeks.map((w) => (
                    <div className="chart-row" key={w.week}>
                      <div>
                        <span>{w.week}</span>
                        <strong>{w.count}</strong>
                      </div>
                      <div className="bar-track">
                        <i
                          style={{
                            width: `${(w.count / Math.max(...data.weeks.map((x) => x.count))) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))
                ) : (
                  <Empty />
                )}
              </section>
            </div>
          </>
        )
      )}
    </>
  );
}
