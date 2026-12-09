import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  Plus,
  Bell,
  Package,
  ChartNoAxesCombined,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  LifeBuoy,
  MessageCircle,
  UserRound,
  UsersRound,
  Leaf,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { Logo } from './UI';
export default function Layout() {
  const { user, expiresAt, signOut } = useAuth();
  const [mobile, setMobile] = useState(false);
  const [unread, setUnread] = useState(0);
  const [remaining, setRemaining] = useState(120);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await api('/notifications');
        if (active) setUnread(data.notifications.filter((n) => !n.read_at).length);
      } catch {
        /* The page displays service errors separately. */
      }
    }
    void load();
    const timer = setInterval(() => {
      void load();
      setRemaining(Math.ceil((new Date(expiresAt) - Date.now()) / 60000));
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [expiresAt]);
  const links = [
    ['/app', LayoutDashboard, 'Overview'],
    [
      '/app/reports',
      ClipboardList,
      user.role === 'reporter'
        ? 'My reports'
        : user.role === 'maintenance'
          ? 'Assigned work'
          : 'All reports',
    ],
    ...(user.role !== 'maintenance'
      ? [['/app/new', Plus, user.role === 'coordinator' ? 'Assisted report' : 'New report']]
      : []),
    ['/app/assistant', MessageCircle, 'Assistant'],
    ['/app/notifications', Bell, 'Notifications'],
    ...(user.role !== 'reporter' ? [['/app/equipment', Package, 'Equipment']] : []),
    ...(user.role === 'coordinator'
      ? [
          ['/app/staff', UsersRound, 'Staff accounts'],
          ['/app/analytics', ChartNoAxesCombined, 'Analytics'],
          ['/app/audit', ShieldCheck, 'Audit trail'],
        ]
      : []),
  ];
  return (
    <div className="workspace">
      <aside className={`sidebar ${mobile ? 'is-open' : ''}`}>
        <div className="sidebar-logo">
          <Logo />
          <button
            className="icon-button mobile-only"
            onClick={() => setMobile(false)}
            aria-label="Close menu"
          >
            <X />
          </button>
        </div>
        <div className="campus-label">
          <span className="campus-square">C</span>
          <div>
            CTU Argao Campus<small>Facilities workspace</small>
          </div>
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav aria-label="Main navigation">
          {links.map(([to, Icon, label]) => (
            <NavLink key={to} to={to} end={to === '/app'} onClick={() => setMobile(false)}>
              <Icon size={19} />
              {label}
              {to === '/app/notifications' && unread > 0 && (
                <span className="nav-count">{unread}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="campus-note">
            <Leaf size={21} />
            <strong>Small fixes. Big difference.</strong>
            <p>A little care makes a better campus for everyone.</p>
          </div>
          <NavLink className="help-link" to="/app/help">
            <LifeBuoy size={18} /> Help & accessibility
          </NavLink>
          <div className="user-card">
            <Link to="/app/profile" className="avatar" aria-label="Account settings">
              {user.name
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')}
            </Link>
            <Link to="/app/profile" className="user-name">
              {user.name}
              <small>{user.role}</small>
            </Link>
            <button className="icon-button" onClick={signOut} aria-label="Sign out">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      {mobile && (
        <button
          className="menu-scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="workspace-body">
        <header className="workspace-top">
          <div className="top-location">
            <button
              className="icon-button mobile-only"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <span>
              CampusFix <span className="breadcrumb-slash">/</span>{' '}
              {user.role === 'coordinator'
                ? 'Coordinator'
                : user.role === 'maintenance'
                  ? 'Maintenance'
                  : 'Reporter'}{' '}
              workspace
            </span>
          </div>
          <div className="top-actions">
            <span className="desktop-only">A better campus, together</span>
            <Link
              className="icon-button notification-icon"
              to="/app/notifications"
              aria-label={`${unread} unread notifications`}
            >
              <Bell size={20} />
              {unread > 0 && <i />}
            </Link>
            <Link className="mini-avatar" to="/app/profile" aria-label="Profile">
              <UserRound size={18} />
            </Link>
          </div>
        </header>
        {remaining <= 5 && (
          <div role="alert" className="session-warning">
            Your session expires in {Math.max(0, remaining)} minutes. Save your changes before
            signing in again.
          </div>
        )}
        <main id="main-content" className="main-content">
          <Outlet />
        </main>
        <footer className="workspace-footer">
          <span>CampusFix · CTU Argao Campus</span>
          <Link to="/privacy">Privacy & data use</Link>
        </footer>
      </div>
    </div>
  );
}
