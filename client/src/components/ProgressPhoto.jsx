import { useEffect, useState } from 'react';
import { Image, X } from 'lucide-react';
import { api } from '../lib/api';
import { ErrorMessage, Loading } from './UI';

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
