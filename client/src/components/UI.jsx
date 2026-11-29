import { Link } from 'react-router-dom';
import { ArrowUpRight, LoaderCircle, Inbox, CheckCircle2 } from 'lucide-react';
import { formatDate } from '../lib/api';
export function Logo() {
  return (
    <Link className="brand" to="/" aria-label="CampusFix home">
      <img src="/logo.svg" alt="" />
      <span>
        Campus<span>Fix</span>
      </span>
    </Link>
  );
}
export function StatusBadge({ status }) {
  return (
    <span className={`badge status-${status.toLowerCase().replaceAll(' ', '-')}`}>{status}</span>
  );
}
export function Priority({ value }) {
  return (
    <span className={`priority priority-${value.toLowerCase()}`}>
      <i />
      {value}
    </span>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" size={22} /> Loading your workspace…
    </div>
  );
}
export function ErrorMessage({ message }) {
  return message ? (
    <div className="message error" role="alert">
      {message}
    </div>
  ) : null;
}
export function Success({ message }) {
  return message ? (
    <div className="message success" role="status">
      <CheckCircle2 size={18} />
      {message}
    </div>
  ) : null;
}
export function Empty({
  title = 'All clear for now',
  description = 'New activity will appear here.',
}) {
  return (
    <div className="empty">
      <Inbox size={36} />
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}
export function PageHeader({ eyebrow, title, description, action }) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow || 'YOUR CAMPUS, CONNECTED'}</p>
        <h1>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
export function ReportTable({ reports }) {
  if (!reports.length)
    return (
      <Empty
        title="No reports found"
        description="Try a different search, or submit the first report."
      />
    );
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Report</th>
            <th>Location</th>
            <th>Status</th>
            <th>Priority</th>
            <th>Submitted</th>
            <th>
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {reports.map((report) => (
            <tr key={report.id}>
              <td>
                <Link className="report-link" to={`/app/reports/${report.id}`}>
                  {report.title}
                </Link>
                <small>
                  {report.reference} <span className="dot-divider">·</span> {report.category_name}
                </small>
              </td>
              <td>
                {report.building}
                <small>{report.room}</small>
              </td>
              <td>
                <StatusBadge status={report.status} />
              </td>
              <td>
                <Priority value={report.priority} />
              </td>
              <td className="date-cell">{formatDate(report.created_at)}</td>
              <td>
                <Link
                  className="icon-button"
                  to={`/app/reports/${report.id}`}
                  aria-label={`Open ${report.reference}`}
                >
                  <ArrowUpRight size={19} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
