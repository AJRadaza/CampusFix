import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  ClipboardList,
  Clock3,
  Wrench,
  CheckCircle2,
  Leaf,
  Lightbulb,
  Monitor,
  Building2,
  Settings2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, isOpen } from '../lib/api';
import { PageHeader, Loading, ErrorMessage, ReportTable } from '../components/UI';
export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    Promise.all([api('/summary'), api('/reports')])
      .then(([summary, list]) => {
        if (active) setData({ ...summary, ...list });
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  const counts = data?.counts || [];
  const total = counts.reduce((n, s) => n + s.count, 0);
  const active = counts.filter((s) => isOpen(s.status)).reduce((n, s) => n + s.count, 0);
  const count = (status) => counts.find((s) => s.status === status)?.count || 0;
  const stats = [
    [ClipboardList, 'Total reports', total, 'All reports in your workspace'],
    [
      Clock3,
      'Awaiting attention',
      count('Submitted') + count('Under Review') + count('Needs Information'),
      'Submitted and under review',
    ],
    [Wrench, 'In progress', count('Assigned') + count('In Progress'), 'Assigned or being repaired'],
    [CheckCircle2, 'Verified repairs', count('Closed'), 'Completed and closed'],
  ];
  return (
    <>
      <PageHeader
        eyebrow="LET’S MAKE OUR CAMPUS BETTER"
        title={`Good day, ${user.name.split(' ')[0]}.`}
        description={
          user.role === 'coordinator'
            ? 'Here’s what needs your attention across campus.'
            : user.role === 'maintenance'
              ? 'Your assigned work, organized in one place.'
              : 'Your voice helps build a campus we’re all proud of.'
        }
        action={
          user.role !== 'maintenance' && (
            <Link className="button primary" to="/app/new">
              <Plus size={18} />
              {user.role === 'coordinator' ? 'Assisted report' : 'Report an issue'}
            </Link>
          )
        }
      />
      <ErrorMessage message={error} />
      {!data && !error ? (
        <Loading />
      ) : (
        data && (
          <>
            <section className="welcome-banner">
              <div>
                <span className="eyebrow">SMALL FIXES. BIG DIFFERENCE.</span>
                <h2>Every report moves us forward.</h2>
                <p>
                  {active
                    ? `${active} open ${active === 1 ? 'report is' : 'reports are'} helping us see what needs care.`
                    : 'A little attention makes better spaces for everyone.'}
                </p>
              </div>
              <div className="banner-art" aria-hidden="true">
                <Leaf size={62} />
                <div className="banner-ring" />
                <span>Report. Track. Fix.</span>
              </div>
            </section>
            <div className="stats-grid">
              {stats.map(([Icon, label, value, description]) => (
                <Link
                  to={`/app/reports${label === 'Verified repairs' ? '?status=Closed' : label === 'Awaiting attention' ? '?status=Awaiting%20attention' : label === 'In progress' ? '?status=Active%20work' : ''}`}
                  className="stat-card"
                  key={label}
                >
                  <div className="stat-label">
                    {label}
                    <Icon size={19} />
                  </div>
                  <strong>{value}</strong>
                  <small>{description}</small>
                </Link>
              ))}
            </div>
            <div className="dashboard-grid">
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Recent reports</h2>
                    <p>A clear view of what’s happening.</p>
                  </div>
                  <Link className="small-link" to="/app/reports">
                    View all reports
                  </Link>
                </div>
                <ReportTable reports={data.reports.slice(0, 5)} />
              </section>
              <section className="panel category-panel">
                <div className="panel-heading">
                  <div>
                    <h2>By category</h2>
                    <p>Four areas. One better campus.</p>
                  </div>
                </div>
                {[
                  ['Electrical', Lightbulb],
                  ['Mechanical', Settings2],
                  ['ICT', Monitor],
                  ['Civil and Sanitary', Building2],
                ].map(([name, Icon]) => {
                  const value = data.categories.find((c) => c.name === name)?.count || 0;
                  return (
                    <div className="category-row" key={name}>
                      <span className="category-icon">
                        <Icon size={20} />
                      </span>
                      <div>
                        <span>{name}</span>
                        <div className="bar-track">
                          <i style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
                        </div>
                      </div>
                      <strong>{value}</strong>
                    </div>
                  );
                })}
                <div className="category-note">
                  <Leaf size={18} />
                  <span>Good spaces start with people who care.</span>
                </div>
              </section>
            </div>
            <div className="bottom-note">
              <ShieldNote />{' '}
              <p>
                See an urgent hazard? Contact the campus maintenance or security desk immediately.
                CampusFix is for routine maintenance reporting.
              </p>
            </div>
          </>
        )
      )}
    </>
  );
}
function ShieldNote() {
  return <Lightbulb size={21} />;
}
