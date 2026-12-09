import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { MapPin, UserRound, CalendarDays, ClipboardCheck, Pencil, RefreshCw } from 'lucide-react';
import QRCode from 'qrcode';
import { ProgressPhoto } from '../components/ProgressPhoto';
import { useAuth } from '../context/AuthContext';
import { api, formatDate } from '../lib/api';
import { photoTypes, readPhoto } from '../lib/photo';
import {
  PageHeader,
  StatusBadge,
  Priority,
  Loading,
  ErrorMessage,
  Success,
  Field,
} from '../components/UI';
import { transitions as actions } from '../../../shared/workflow.js';
const labels = {
  'Under Review': 'Begin review',
  Assigned: 'Assign maintenance',
  'Needs Information': 'Request information',
  Rejected: 'Reject report',
  'In Progress': 'Start / continue work',
  Resolved: 'Submit completed repair',
  Closed: 'Verify and close',
  Submitted: 'Resubmit for review',
  Cancelled: 'Cancel report',
};
export default function ReportDetail() {
  const { id } = useParams();
  return <ReportDetailContent key={id} id={id} />;
}

function ReportDetailContent({ id }) {
  const { user } = useAuth();
  const location = useLocation();
  const [photo, setPhoto] = useState('');
  const [selectedAction, setSelectedAction] = useState('');
  const [photoVersion, setPhotoVersion] = useState(null);
  const [data, setData] = useState(null),
    [staff, setStaff] = useState([]),
    [error, setError] = useState(''),
    [success, setSuccess] = useState(location.state?.message || ''),
    [busy, setBusy] = useState(false),
    [reload, setReload] = useState(0),
    [qr, setQr] = useState('');
  useEffect(() => {
    let active = true;
    Promise.all([api(`/reports/${id}`), user.role === 'coordinator' ? api('/staff') : null])
      .then(([result, s]) => {
        if (active) {
          setData(result);
          setStaff(s?.users || []);
          setError('');
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [id, user.role, reload]);
  useEffect(() => {
    if (data?.report.status === 'Closed')
      QRCode.toDataURL(`${window.location.origin}/verify/${id}`, {
        width: 192,
        margin: 1,
        color: { dark: '#244d40', light: '#ffffff' },
      })
        .then(setQr)
        .catch(() => {});
  }, [data, id]);
  useEffect(() => {
    if (!data?.report.has_photo) return;
    let url,
      active = true;
    api(`/reports/${id}/photo`, { download: true })
      .then((blob) => {
        url = URL.createObjectURL(blob);
        if (active) setPhoto(url);
        else URL.revokeObjectURL(url);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [data, id]);
  async function transition(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const attachment = values.photo?.size ? await readPhoto(values.photo) : null;
      const result = await api(`/reports/${id}/transitions`, {
        method: 'POST',
        body: {
          status: values.status,
          note: values.note,
          ...(attachment ? { photo: attachment } : {}),
          version: data.report.version,
          ...(values.status === 'Assigned' ? { assigneeId: values.assigneeId } : {}),
          ...(user.role === 'coordinator' && !['Cancelled', 'Submitted'].includes(values.status)
            ? { priority: values.priority }
            : {}),
        },
      });
      setSuccess(result.message);
      form.reset();
      setSelectedAction('');
      setPhotoVersion(null);
      setReload((n) => n + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return (
      <>
        <ErrorMessage message={error} />
        {!error && <Loading />}
      </>
    );
  const { report, history } = data;
  const own = report.reporter_id === user.id;
  const available = [
    ...(actions[user.role]?.[report.status] || []),
    ...(own && user.role !== 'reporter' ? actions.reporter[report.status] || [] : []),
  ];
  const action = available.includes(selectedAction) ? selectedAction : available[0];
  const canAttachPhoto =
    user.role === 'maintenance' &&
    report.assignee_id === user.id &&
    report.status === 'In Progress' &&
    action === 'In Progress';
  const photoSelected = canAttachPhoto && photoVersion === report.version;
  return (
    <>
      <Link className="back-link" to="/app/reports">
        Back to reports
      </Link>
      <PageHeader
        eyebrow={report.reference}
        title={report.title}
        description={`${report.category_name} · Submitted ${formatDate(report.created_at)}`}
        action={
          <div className="heading-actions">
            <StatusBadge status={report.status} />
            <Link className="button secondary" to={`/app/assistant?report=${id}`}>
              Ask about this report
            </Link>
            <button
              className="icon-button"
              aria-label="Refresh report"
              onClick={() => setReload((n) => n + 1)}
            >
              <RefreshCw size={18} />
            </button>
          </div>
        }
      />
      <Success message={success} />
      <ErrorMessage message={error} />
      <div className="detail-grid">
        <div className="detail-main">
          <section className="panel detail-card">
            <div className="panel-heading">
              <h2>Report details</h2>
              {own && ['Submitted', 'Needs Information'].includes(report.status) && (
                <Link className="small-link" to={`/app/reports/${id}/edit`}>
                  <Pencil size={15} /> Edit report
                </Link>
              )}
            </div>
            {photo && (
              <img
                className="report-photo"
                src={photo}
                alt="Photo attached to this maintenance report"
              />
            )}
            <p className="description-text">{report.description}</p>
            <dl className="details-list">
              <div>
                <dt>
                  <MapPin size={17} /> Location
                </dt>
                <dd>
                  {report.building} · {report.room}
                </dd>
              </div>
              <div>
                <dt>
                  <UserRound size={17} /> Reported by
                </dt>
                <dd>
                  {report.reporter_name}
                  {Boolean(report.assisted) && ' · Staff assisted'}
                </dd>
              </div>
              <div>
                <dt>
                  <ClipboardCheck size={17} /> Assigned to
                </dt>
                <dd>{report.assignee_name || 'Awaiting assignment'}</dd>
              </div>
              <div>
                <dt>
                  <CalendarDays size={17} /> Priority
                </dt>
                <dd>
                  <Priority value={report.priority} />
                </dd>
              </div>
              {report.asset_tag && (
                <div>
                  <dt>Equipment</dt>
                  <dd>
                    {report.asset_tag} · {report.equipment_name}
                  </dd>
                </div>
              )}
            </dl>
          </section>
          <section className="panel timeline-panel">
            <div className="panel-heading">
              <div>
                <h2>Every step, in the open</h2>
                <p>Your report’s maintenance history.</p>
              </div>
            </div>
            <ol className="timeline">
              {history.map((entry, i) => (
                <li key={entry.id}>
                  <span
                    className={`timeline-marker ${i === history.length - 1 ? 'current' : ''}`}
                  />
                  <div className="timeline-title">
                    <strong>{entry.has_photo ? 'Progress photo' : entry.to_status}</strong>
                    <time>{formatDate(entry.created_at)}</time>
                  </div>
                  <p>{entry.note}</p>
                  <small>{entry.actor_name}</small>
                  {Boolean(entry.has_photo) && <ProgressPhoto reportId={id} eventId={entry.id} />}
                </li>
              ))}
            </ol>
          </section>
        </div>
        <aside className="detail-aside">
          {available.length > 0 ? (
            <form className="panel action-card" onSubmit={transition}>
              <h2>{user.role === 'reporter' ? 'Manage your report' : 'Next action'}</h2>
              <p className="muted small">
                Changes are recorded in the timeline and shared with the reporter.
              </p>
              <Field label="Action">
                <select
                  name="status"
                  value={action}
                  required
                  disabled={busy}
                  onChange={(event) => {
                    setSelectedAction(event.target.value);
                    setPhotoVersion(null);
                  }}
                >
                  {available.map((s) => (
                    <option value={s} key={s}>
                      {labels[s]}
                    </option>
                  ))}
                </select>
              </Field>
              {user.role === 'coordinator' && (
                <>
                  <Field
                    label="Maintenance personnel"
                    hint="Required when assigning. Other actions keep the current assignment."
                  >
                    <select name="assigneeId" defaultValue={report.assignee_id || ''}>
                      <option value="">Select personnel</option>
                      {staff
                        .filter((s) => s.role === 'maintenance' && s.active)
                        .map((s) => (
                          <option value={s.id} key={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                  </Field>
                  <Field label="Priority">
                    <select name="priority" defaultValue={report.priority}>
                      {['Low', 'Normal', 'High'].map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </Field>
                </>
              )}
              {canAttachPhoto && (
                <Field
                  label="Progress photo (optional)"
                  hint="JPEG, PNG, or WebP up to 2 MB. Keep faces and personal details out of the photo."
                >
                  <input
                    key={report.version}
                    name="photo"
                    type="file"
                    accept={photoTypes}
                    disabled={busy}
                    onChange={(event) =>
                      setPhotoVersion(event.target.files?.length ? report.version : null)
                    }
                  />
                </Field>
              )}
              <Field
                label={
                  photoSelected ? 'Update or repair notes (optional)' : 'Update or repair notes'
                }
                hint={photoSelected ? 'These notes will appear as the photo caption.' : undefined}
              >
                <textarea
                  name="note"
                  rows={4}
                  required={!photoSelected}
                  minLength={photoSelected ? undefined : 5}
                  maxLength={2000}
                  disabled={busy}
                  placeholder={
                    photoSelected
                      ? 'What does this photo show?'
                      : 'Explain the action or work completed…'
                  }
                />
              </Field>
              <button className="button primary full-width" disabled={busy}>
                {busy ? 'Saving…' : 'Confirm update'}
              </button>
            </form>
          ) : (
            <div className="guidance-card">
              <ClipboardCheck size={24} />
              <h3>{report.status === 'Closed' ? 'Repair verified.' : 'You’re up to date.'}</h3>
              <p>
                {report.status === 'Closed'
                  ? 'The coordinator has verified the completed repair. Thank you for helping care for our campus.'
                  : 'The next update will appear here. You can also check your notifications.'}
              </p>
            </div>
          )}
          {report.status === 'Closed' && (
            <section className="panel qr-card">
              <h3>Verified completion</h3>
              {qr && (
                <img
                  src={qr}
                  alt="QR code for this repair’s completion verification"
                  width="192"
                  height="192"
                />
              )}
              <p>Scan to check the repair’s verified status. Personal details are kept private.</p>
              <Link className="small-link" to={`/verify/${id}`}>
                Open verification record
              </Link>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
