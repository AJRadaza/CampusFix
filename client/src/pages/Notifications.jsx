import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { api, formatDate } from '../lib/api';
import { useResource } from '../lib/useResource';
import { PageHeader, Loading, ErrorMessage, Empty } from '../components/UI';
export function Notifications() {
  const { data, error, setData, setError } = useResource('/notifications');
  async function read() {
    try {
      await api('/notifications/read', { method: 'PATCH' });
      setData((old) => ({
        ...old,
        notifications: old.notifications.map((n) => ({ ...n, read_at: new Date().toISOString() })),
      }));
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <>
      <PageHeader
        title="You’re in the loop."
        description="Updates from the people taking care of your campus."
        action={
          <button className="button secondary" onClick={read}>
            <CheckCheck size={18} />
            Mark all as read
          </button>
        }
      />
      <ErrorMessage message={error} />
      {!data && !error ? (
        <Loading />
      ) : (
        data && (
          <section className="panel notification-list">
            {data.notifications.length ? (
              data.notifications.map((n) => (
                <Link
                  className={`notification-item ${n.read_at ? '' : 'unread'}`}
                  key={n.id}
                  to={n.report_id ? `/app/reports/${n.report_id}` : '/app'}
                >
                  <span className="category-icon">
                    <Bell size={20} />
                  </span>
                  <div>
                    <p>{n.message}</p>
                    <time>{formatDate(n.created_at)}</time>
                  </div>
                  {!n.read_at && <span className="tiny-dot" aria-label="Unread" />}
                </Link>
              ))
            ) : (
              <Empty
                title="Nothing new just yet"
                description="You’ll see report updates here as they happen."
              />
            )}
          </section>
        )
      )}
    </>
  );
}
