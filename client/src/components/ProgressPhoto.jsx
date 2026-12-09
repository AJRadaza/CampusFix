import { useEffect, useState } from 'react';
import { Camera, Image, X } from 'lucide-react';
import { api } from '../lib/api';
import { ErrorMessage, Field, Loading } from './UI';

const supportedTypes = ['image/jpeg', 'image/png', 'image/webp'];

function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('We could not open that photo. Choose it again.'));
    reader.readAsDataURL(file);
  });
}

export function ProgressPhotoForm({ busy, onSave }) {
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const file = values.get('photo');
    setError('');
    if (!file?.size || !supportedTypes.includes(file.type)) {
      setError('Choose a JPEG, PNG, or WebP photo.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Choose a photo that is 2 MB or smaller.');
      return;
    }
    setReading(true);
    try {
      const photo = await readPhoto(file);
      const saved = await onSave({ status: 'In Progress', note: values.get('caption'), photo });
      if (saved) form.reset();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setReading(false);
    }
  }

  return (
    <form className="panel action-card" onSubmit={submit}>
      <h2>Photo update</h2>
      <Field
        label="Progress photo"
        hint="JPEG, PNG, or WebP up to 2 MB. Keep faces and personal details out of the photo."
      >
        <input name="photo" type="file" accept={supportedTypes.join(',')} required />
      </Field>
      <Field label="Caption (optional)">
        <textarea
          name="caption"
          rows={2}
          maxLength={2000}
          placeholder="What does this photo show?"
        />
      </Field>
      <ErrorMessage message={error} />
      <button className="button primary full-width" disabled={busy || reading}>
        <Camera size={17} aria-hidden="true" />
        {reading ? 'Posting…' : 'Post photo update'}
      </button>
    </form>
  );
}

function ProgressImage({ reportId, eventId }) {
  const [src, setSrc] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let url;
    api(`/reports/${reportId}/history/${eventId}/photo`, {
      download: true,
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
    })
      .then((blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [reportId, eventId]);

  if (error) return <ErrorMessage message={error} />;
  if (!src) return <Loading />;
  return (
    <img className="progress-photo" src={src} alt="Maintenance progress for this timeline entry" />
  );
}

export function ProgressPhoto({ reportId, eventId }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="progress-attachment">
      <button
        className="button secondary"
        type="button"
        aria-expanded={open}
        aria-controls={`progress-photo-${eventId}`}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X size={17} aria-hidden="true" /> : <Image size={17} aria-hidden="true" />}
        {open ? 'Hide progress photo' : 'View progress photo'}
      </button>
      <div id={`progress-photo-${eventId}`}>
        {open && <ProgressImage reportId={reportId} eventId={eventId} />}
      </div>
    </div>
  );
}
