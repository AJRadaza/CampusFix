import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Lightbulb, Settings2, Monitor, Building2, Info, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { PageHeader, Field, Loading, ErrorMessage } from '../components/UI';
export default function ReportForm() {
  const { id } = useParams(),
    navigate = useNavigate(),
    { user } = useAuth();
  const [catalog, setCatalog] = useState(null),
    [equipment, setEquipment] = useState([]),
    [staff, setStaff] = useState([]),
    [report, setReport] = useState(null);
  const [photo, setPhoto] = useState('');
  const [category, setCategory] = useState('electrical'),
    [location, setLocation] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      api('/catalog'),
      api('/equipment'),
      user.role === 'coordinator' ? api('/staff') : null,
      id ? api(`/reports/${id}`) : null,
    ])
      .then(([c, e, s, r]) => {
        if (!active) return;
        setCatalog(c);
        setEquipment(e.equipment);
        setStaff(s?.users || []);
        if (r) {
          setReport(r.report);
          setCategory(r.report.category_id);
          setLocation(r.report.location_id);
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [id, user.role]);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const body = {
      title: form.title,
      description: form.description,
      categoryId: category,
      locationId: location,
      equipmentId: form.equipmentId || null,
      ...(photo ? { photo } : {}),
      ...(id
        ? { version: report.version }
        : user.role === 'coordinator'
          ? { assisted: true, reporterId: form.reporterId }
          : {}),
    };
    try {
      const result = await api(id ? `/reports/${id}` : '/reports', {
        method: id ? 'PATCH' : 'POST',
        body,
      });
      navigate(`/app/reports/${id || result.id}`, {
        state: {
          message: id
            ? 'Your report was updated.'
            : 'Your report has been submitted. We’ll keep you updated here.',
        },
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (!catalog || (id && !report))
    return (
      <>
        <ErrorMessage message={error} />
        {!error && <Loading />}
      </>
    );
  return (
    <>
      <PageHeader
        title={
          id
            ? 'Update your report'
            : user.role === 'coordinator'
              ? 'Report with staff assistance'
              : 'What needs a little care?'
        }
        description={
          user.role === 'coordinator'
            ? 'Help a community member submit a report from the maintenance desk.'
            : 'A few details help our team get the right people to the right place.'
        }
      />
      <div className="form-layout">
        <form className="panel report-form" onSubmit={submit}>
          <ErrorMessage message={error} />
          {user.role === 'coordinator' && !id && (
            <Field
              label="Who are you helping?"
              hint="Select the reporter’s existing account after obtaining their consent."
            >
              <select name="reporterId" required defaultValue="">
                <option value="" disabled>
                  Select a reporter
                </option>
                {staff
                  .filter((s) => s.role === 'reporter' && s.active)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          <fieldset className="category-fieldset">
            <legend>Maintenance category</legend>
            <div className="category-options">
              {[
                ['electrical', 'Electrical', Lightbulb],
                ['mechanical', 'Mechanical', Settings2],
                ['ict', 'ICT', Monitor],
                ['civil-sanitary', 'Civil and Sanitary', Building2],
              ].map(([value, label, Icon]) => (
                <label key={value} className={category === value ? 'selected' : ''}>
                  <input
                    type="radio"
                    name="category"
                    value={value}
                    checked={category === value}
                    onChange={() => setCategory(value)}
                  />
                  <Icon size={22} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Give your report a title">
            <input
              name="title"
              required
              minLength={5}
              maxLength={150}
              defaultValue={report?.title || ''}
              placeholder="e.g. Flickering light outside Room 201"
            />
          </Field>
          <Field label="Campus location">
            <select required value={location} onChange={(e) => setLocation(e.target.value)}>
              <option value="" disabled>
                Select a building and room or area
              </option>
              {catalog.locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.building} · {l.room}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Equipment (optional)">
            <select
              key={`${category}-${location}`}
              name="equipmentId"
              defaultValue={report?.equipment_id || ''}
            >
              <option value="">No specific equipment / not listed</option>
              {equipment
                .filter((e) => e.category_id === category && e.location_id === location)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.asset_tag} · {e.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field
            label="Describe the issue"
            hint="15–4,000 characters. Include what happened and where. Avoid names, student IDs, or other personal information."
          >
            <textarea
              name="description"
              rows={5}
              required
              minLength={15}
              maxLength={4000}
              defaultValue={report?.description || ''}
              placeholder="What is damaged or not working? When did you notice it?"
            />
          </Field>
          <Field
            label="Photo (optional)"
            hint="JPEG, PNG, or WebP up to 2 MB and 16 megapixels. Avoid faces and personal information. Image location metadata is removed."
          >
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                setPhoto('');
                if (!file) return;
                if (file.size > 2 * 1024 * 1024) {
                  setError('Choose a photo smaller than 2 MB.');
                  e.target.value = '';
                  return;
                }
                const reader = new FileReader();
                reader.onload = () => {
                  setPhoto(reader.result);
                  setError('');
                };
                reader.onerror = () =>
                  setError('We could not open that file. Please choose it again.');
                reader.readAsDataURL(file);
              }}
            />
            {photo && <img className="photo-preview" src={photo} alt="Selected report photo" />}
          </Field>
          <div className="form-actions">
            <Link className="button secondary" to={id ? `/app/reports/${id}` : '/app/reports'}>
              Cancel
            </Link>
            <button className="button primary" disabled={busy}>
              <Send size={17} />
              {busy ? 'Saving…' : id ? 'Save changes' : 'Submit report'}
            </button>
          </div>
        </form>
        <aside className="form-aside">
          <div className="guidance-card">
            <Info size={23} />
            <h3>A helpful report goes a long way.</h3>
            <p>
              Be specific about the location and what needs attention. One issue per report makes it
              easier to track.
            </p>
            <hr />
            <h4>What happens next?</h4>
            <ol>
              <li>Your coordinator reviews the report.</li>
              <li>The right maintenance personnel are assigned.</li>
              <li>You receive progress updates.</li>
              <li>The coordinator verifies the repair.</li>
            </ol>
          </div>
          <p className="muted small">
            For immediate danger, keep your distance and contact the campus maintenance or security
            desk.
          </p>
        </aside>
      </div>
    </>
  );
}
