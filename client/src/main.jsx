import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Landing from './pages/Landing';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Reports from './pages/Reports';
import ReportForm from './pages/ReportForm';
import ReportDetail from './pages/ReportDetail';
import { Notifications } from './pages/Notifications';
import { Equipment } from './pages/Equipment';
import { Analytics } from './pages/Analytics';
import { Audit } from './pages/Audit';
import { StaffAccounts } from './pages/StaffAccounts';
import { Profile } from './pages/Profile';
import Assistant from './pages/Assistant';
import { Help } from './pages/Help';

import { Privacy, Verification, NotFound } from './pages/PublicPages';
import './styles.css';
function Protected({ roles }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/app" replace />;
  return <Outlet />;
}
class ErrorBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="not-found">
        <h1>Something needs a quick fix.</h1>
        <p>Reload this page to try again. You will need to sign in.</p>
        <button className="button primary" onClick={() => window.location.reload()}>
          Reload CampusFix
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}
function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <a className="skip-link" href="#main-content">
            Skip to content
          </a>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Auth />} />
            <Route path="/register" element={<Auth mode="register" />} />
            <Route path="/forgot-password" element={<Auth mode="forgot" />} />
            <Route path="/reset-password" element={<Auth mode="reset" />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/verify/:id" element={<Verification />} />
            <Route element={<Protected />}>
              <Route path="/app" element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route path="reports" element={<Reports />} />
                <Route path="reports/:id" element={<ReportDetail />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="profile" element={<Profile />} />
                <Route path="assistant" element={<Assistant />} />
                <Route path="help" element={<Help />} />
                <Route element={<Protected roles={['coordinator', 'reporter']} />}>
                  <Route path="new" element={<ReportForm />} />
                  <Route path="reports/:id/edit" element={<ReportForm />} />
                </Route>
                <Route element={<Protected roles={['coordinator', 'maintenance']} />}>
                  <Route path="equipment" element={<Equipment />} />
                </Route>
                <Route element={<Protected roles={['coordinator']} />}>
                  <Route path="analytics" element={<Analytics />} />
                  <Route path="staff" element={<StaffAccounts />} />
                  <Route path="audit" element={<Audit />} />
                </Route>
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
