import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { formatDate } from '../lib/api';
import { useResource } from '../lib/useResource';
import { PageHeader, Loading, ErrorMessage } from '../components/UI';
export function Audit() {
  const [page, setPage] = useState(1);
  const { data, error } = useResource(`/audit?page=${page}`);
  return (
    <>
      <PageHeader
        title="Accountability at every step."
        description="A record of sign-ins, access, and important changes. Times shown in Philippine time."
      />
      <ErrorMessage message={error} />
      {!data && !error ? (
        <Loading />
      ) : (
        data && (
          <section className="panel">
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Who</th>
                    <th>Record</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {data.entries.map((entry) => (
                    <tr key={entry.id}>
                      <td>
                        <span className="audit-action">
                          <ShieldCheck size={15} />
                          {entry.action}
                        </span>
                      </td>
                      <td>{entry.actor_name || 'Unauthenticated'}</td>
                      <td>
                        {entry.entity_type}
                        <small className="mono">{entry.entity_id || '—'}</small>
                      </td>
                      <td>{formatDate(entry.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <span>
                {data.total} audit entries · Page {page}
              </span>
              <div>
                <button
                  className="button secondary compact"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </button>
                <button
                  className="button secondary compact"
                  disabled={page * 50 >= data.total}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        )
      )}
    </>
  );
}
