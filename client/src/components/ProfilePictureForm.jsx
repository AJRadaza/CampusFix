import { useState } from 'react';
import { Camera } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { photoTypes, readPhoto } from '../lib/photo';
import { AccountAvatar } from './AccountAvatar';
import { ErrorMessage, Field, Success } from './UI';

export function ProfilePictureForm() {
  const { avatarUrl, updateAvatar } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function changePhoto(file, form) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const photo = file === null ? null : await readPhoto(file);
      await updateAvatar(photo);
      form?.reset();
      setMessage(photo ? 'Profile picture saved.' : 'Profile picture removed.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    void changePhoto(new FormData(form).get('photo'), form);
  }

  return (
    <form className="panel profile-form" onSubmit={save}>
      <div className="profile-picture-heading">
        <div className="avatar profile-picture-preview">
          <AccountAvatar />
        </div>
        <div>
          <h2>Profile picture</h2>
          <p className="muted">Shown in your account menu.</p>
        </div>
      </div>
      <ErrorMessage message={error} />
      <Success message={message} />
      <Field label="Choose a picture" hint="JPEG, PNG, or WebP up to 2 MB.">
        <input name="photo" type="file" accept={photoTypes} required disabled={busy} />
      </Field>
      <div className="profile-picture-actions">
        <button className="button primary" disabled={busy}>
          <Camera size={17} aria-hidden="true" />
          {busy ? 'Saving…' : 'Save picture'}
        </button>
        {avatarUrl && (
          <button
            className="button secondary"
            type="button"
            disabled={busy}
            onClick={() => void changePhoto(null)}
          >
            Remove picture
          </button>
        )}
      </div>
    </form>
  );
}
