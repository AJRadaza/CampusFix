import { useState } from 'react';
import { Package, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, formatDate } from '../lib/api';
import { useResource } from '../lib/useResource';
import {
  PageHeader,
  Loading,
  ErrorMessage,
  Success,
  Empty,
  Field,
  StatusBadge,
} from '../components/UI';
export function Equipment() {
  const { user } = useAuth();
  const [reload, setReload] = useState(0);
  const { data, error, setError } = useResource(`/equipment?reload=${reload}`);
  const catalog = useResource('/catalog');
  const [open, setOpen] = useState(false),
    [selected, setSelected] = useState(null),
    [history, setHistory] = useState(null),
    [success, setSuccess] = useState(''),
    [busy, setBusy] = useState(false);
  async function showHistory(item) {
    setSelected(item);
    setHistory(null);
    try {
      setHistory((await api(`/equipment/${item.id}/history`)).history);
    } catch (e) {
      setError(e.message);
    }
  }
  async function create(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = Object.fromEntries(new FormData(e.currentTarget));
      await api('/equipment', { method: 'POST', body });
      setSuccess('Equipment record added.');
      setOpen(false);
      setReload((n) => n + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeader
        title="Equipment, with a history."
        description="Digital records that keep every repair connected."
        action={
          user.role === 'coordinator' && (
            <button className="button primary" onClick={() => setOpen(!open)}>
              <Plus size={18} />
              {open ? 'Close form' : 'Add equipment'}
            </button>
          )
        }
      />
      <ErrorMessage message={error} />
      <Success message={success} />
      {open && (
        <form className="panel equipment-form" onSubmit={create}>
          <Field label="Asset tag">
            <input name="assetTag" required minLength={2} maxLength={50} />
          </Field>
          <Field label="Equipment name">
            <input name="name" required minLength={2} maxLength={100} />
          </Field>
          <Field label="Category">
            <select name="categoryId" required>
              {catalog.data?.categories.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Location">
            <select name="locationId" required>
              {catalog.data?.locations.map((l) => (
                <option value={l.id} key={l.id}>
                  {l.building} · {l.room}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Condition">
            <select name="condition">
              {['Operational', 'Needs attention', 'Out of service'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <button className="button primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save equipment'}
          </button>
        </form>
      )}
      {!data && !error ? (
        <Loading />
      ) : (
        data && (
          <div className="equipment-grid">
            {data.equipment.length ? (
              data.equipment.map((item) => (
                <button
                  className="panel equipment-card"
                  key={item.id}
                  onClick={() => showHistory(item)}
                >
                  <div>
                    <span className="category-icon">
                      <Package size={22} />
                    </span>
                    <span className="equipment-tag">{item.asset_tag}</span>
                  </div>
                  <h3>{item.name}</h3>
                  <p>{item.category_name}</p>
                  <p>
                    {item.building} · {item.room}
                  </p>
                  <span className="equipment-condition">{item.condition_label}</span>
                  <span className="small-link">View maintenance history</span>
                </button>
              ))
            ) : (
              <Empty title="No equipment records yet" />
            )}
          </div>
        )
      )}
      {selected && (
        <section className="panel history-section">
          <div className="panel-heading">
            <h2>{selected.asset_tag} · Maintenance history</h2>
            <button className="button secondary compact" onClick={() => setSelected(null)}>
              Close
            </button>
          </div>
          {!history ? (
            <Loading />
          ) : history.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Report</th>
                    <th>Update</th>
                    <th>Work notes</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((entry, i) => (
                    <tr key={`${entry.reference}-${i}`}>
                      <td>
                        {entry.reference}
                        <small>{entry.title}</small>
                      </td>
                      <td>
                        <StatusBadge status={entry.to_status} />
                      </td>
                      <td>{entry.note}</td>
                      <td>{formatDate(entry.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No maintenance history yet" />
          )}
        </section>
      )}
    </>
  );
}
