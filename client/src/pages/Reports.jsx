import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Plus, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, statuses } from '../lib/api';
import { PageHeader, ReportTable, Loading, ErrorMessage } from '../components/UI';
export default function Reports() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') || '');
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  const query = params.toString();
  useEffect(() => {
    let active = true;
    api(`/reports?${query}`)
      .then((result) => {
        if (active) {
          setData(result);
          setError('');
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query]);
  function filter(key, value) {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    if (key !== 'page') next.delete('page');
    setLoading(true);
    setParams(next);
  }
  return (
    <>
      <PageHeader
        title={
          user.role === 'reporter'
            ? 'My reports'
            : user.role === 'maintenance'
              ? 'Assigned work'
              : 'Maintenance reports'
        }
        description="Every issue, every update, all in one place."
        action={
          user.role !== 'maintenance' && (
            <Link className="button primary" to="/app/new">
              <Plus size={18} />
              New report
            </Link>
          )
        }
      />
      <section className="panel">
        <div className="report-toolbar">
          <form
            className="search-control"
            onSubmit={(e) => {
              e.preventDefault();
              filter('search', search);
            }}
          >
            <Search size={18} />
            <input
              aria-label="Search reports"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, report ID or building…"
            />
            <button className="small-link">Search</button>
          </form>
          <div className="filter-controls">
            <SlidersHorizontal size={18} />
            <select
              aria-label="Filter by status"
              value={params.get('status') || ''}
              onChange={(e) => filter('status', e.target.value)}
            >
              <option value="">All statuses</option>
              {['Awaiting attention', 'Active work', ...statuses].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Filter by category"
              value={params.get('category') || ''}
              onChange={(e) => filter('category', e.target.value)}
            >
              <option value="">All categories</option>
              {[
                ['electrical', 'Electrical'],
                ['mechanical', 'Mechanical'],
                ['ict', 'ICT'],
                ['civil-sanitary', 'Civil and Sanitary'],
              ].map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>
        <ErrorMessage message={error} />
        {loading ? (
          <Loading />
        ) : (
          data && (
            <>
              <ReportTable reports={data.reports} />
              <div className="pagination">
                <span>
                  {data.total} {data.total === 1 ? 'report' : 'reports'} · Page {data.page} of{' '}
                  {Math.max(1, Math.ceil(data.total / 20))}
                </span>
                <div>
                  <button
                    className="button secondary compact"
                    disabled={data.page <= 1}
                    onClick={() => filter('page', String(data.page - 1))}
                  >
                    Previous
                  </button>
                  <button
                    className="button secondary compact"
                    disabled={data.page * 20 >= data.total}
                    onClick={() => filter('page', String(data.page + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )
        )}
      </section>
    </>
  );
}
