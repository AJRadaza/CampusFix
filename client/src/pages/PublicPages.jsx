import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShieldCheck, Leaf } from 'lucide-react';
import { api, formatDate } from '../lib/api';
import { Logo, ErrorMessage, Loading } from '../components/UI';
export function Privacy() {
  return (
    <div className="public-page">
      <header>
        <Logo />
        <Link to="/app" className="button secondary">
          My workspace
        </Link>
      </header>
      <main id="main-content" className="prose">
        <p className="eyebrow">YOUR TRUST MATTERS</p>
        <h1>Clear about your data.</h1>
        <p>
          CampusFix is a student project for campus maintenance reporting. This installation uses
          fictional demonstration data. It is not an official CTU service until authorized by the
          university.
        </p>
        <h2>What we collect</h2>
        <p>
          Your name, email, password hash, consent time, report content, maintenance updates, and
          access logs. We do not need your student ID, grades, medical information, or precise GPS
          location.
        </p>
        <h2>How it is used</h2>
        <p>
          To manage your account, route maintenance requests, show progress, send in-app
          notifications, and maintain an audit trail. Your optional profile picture appears in your
          own workspace and can be removed in Account settings. Reporters see their own requests.
          Maintenance personnel see assigned work. Coordinators manage the queue.
        </p>
        <h2>Public completion verification</h2>
        <p>
          A QR link on a closed report shows only its reference, category, verified status, and
          completion date. It does not expose names, issue descriptions, or room locations. Anyone
          with the link can check those limited fields.
        </p>
        <h2>Retention and your choices</h2>
        <p>
          For the demonstration, use fictional data only and delete the demonstration database after
          the assessment and backup retention period (30 days). A future campus rollout must obtain
          approval for a records-retention schedule and designate a data protection contact before
          collecting real records.
        </p>
        <p>
          You can correct your name in Account settings and edit a report while it is Submitted or
          Needs Information. For other corrections or deletion requests, contact the project
          coordinator through the maintenance desk.
        </p>
        <h2>Access for everyone</h2>
        <p>
          Ask the maintenance desk for staff-assisted reporting or use the paper fallback when the
          system is down. You may use a keyboard, screen reader, and browser zoom.
        </p>
        <h2>Security</h2>
        <p>
          Passwords are hashed. Access is checked by the server. Sessions expire after two hours. Do
          not include private information about yourself or others in a report.
        </p>
        <h2>AI and other services</h2>
        <p>
          The CampusFix Assistant shows live status and available next steps. For approved classroom
          demo accounts and fictional reports, it can send status labels, workflow steps and demo
          queue counts to Google Gemini for an explanation. Google may use free-tier requests and
          responses to improve its products. The assistant keeps names, emails, report references,
          descriptions, photos and room locations within CampusFix.
        </p>
        <p>
          Vercel hosts the web interface, and Railway hosts the API and database. Password-reset
          emails are delivered through Brevo, which receives your email address and the reset
          message and link. Brevo records delivery events and rewrites links for tracking. We have
          enabled anonymous tracking for future emails so opens and clicks are not associated with
          individual contacts in its reports. Report descriptions and photos are not included in
          reset emails.
        </p>
        <p className="muted">
          Project notice updated 9 December 2026. This notice is a project design statement and does
          not claim formal legal compliance.
        </p>
        <Link className="button primary" to="/">
          Back to CampusFix
        </Link>
      </main>
    </div>
  );
}
export function Verification() {
  const { id } = useParams();
  const [data, setData] = useState(null),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api(`/verify/${id}`)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [id]);
  return (
    <div className="public-page">
      <header>
        <Logo />
        <Link to="/login">Sign in</Link>
      </header>
      <main id="main-content" className="verification-wrap">
        <div className="panel verification-card">
          <ShieldCheck size={42} />
          <p className="eyebrow">CAMPUSFIX VERIFICATION</p>
          <h1>{data ? 'A repair, verified.' : 'Completion record'}</h1>
          <ErrorMessage message={error} />
          {!data && !error ? (
            <Loading />
          ) : (
            data && (
              <>
                <p>{data.message}</p>
                <dl className="details-list">
                  <div>
                    <dt>Reference</dt>
                    <dd>{data.record.reference}</dd>
                  </div>
                  <div>
                    <dt>Category</dt>
                    <dd>{data.record.category}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{data.record.status}</dd>
                  </div>
                  <div>
                    <dt>Verified</dt>
                    <dd>{formatDate(data.record.verified_at)}</dd>
                  </div>
                </dl>
                <p className="muted small">
                  <Leaf size={15} /> Personal details stay private.
                </p>
              </>
            )
          )}
          <Link className="button secondary" to="/">
            Back to CampusFix
          </Link>
        </div>
      </main>
    </div>
  );
}
export function NotFound() {
  return (
    <main id="main-content" className="not-found">
      <h1>This page wandered off.</h1>
      <p>Let’s get you back to your campus.</p>
      <Link className="button primary" to="/">
        Go to CampusFix
      </Link>
    </main>
  );
}
