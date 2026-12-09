import { useState } from 'react';
import { Link } from 'react-router-dom';
import { UserRound, ShieldCheck } from 'lucide-react';
import { ProfilePictureForm } from '../components/ProfilePictureForm';
import { useAuth } from '../context/AuthContext';
import { PageHeader, ErrorMessage, Success, Field } from '../components/UI';
export function Profile() {
  const { user, updateName, signOut } = useAuth();
  const [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await updateName(new FormData(e.currentTarget).get('name'));
      setSuccess('Your account details were updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeader title="Your account." description="A few essentials, kept simple." />
      <div className="profile-grid">
        <div className="profile-main">
          <ProfilePictureForm />
          <form className="panel profile-form" onSubmit={save}>
            <UserRound size={32} />
            <h2>Account details</h2>
            <ErrorMessage message={error} />
            <Success message={success} />
            <Field label="Name">
              <input name="name" defaultValue={user.name} minLength={2} maxLength={100} required />
            </Field>
            <Field label="Email">
              <input value={user.email} readOnly />
            </Field>
            <Field label="Role">
              <input value={user.role} readOnly />
            </Field>
            <button className="button primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save details'}
            </button>
          </form>
        </div>
        <div className="guidance-card">
          <ShieldCheck />
          <h3>Your account, protected.</h3>
          <p>Sessions expire after two hours. Closing or refreshing this tab signs you out.</p>
          <p>
            To change your password, request a secure reset link. A successful password reset signs
            out all active sessions.
          </p>
          <Link className="button secondary" to="/forgot-password">
            Reset password
          </Link>
          <button className="text-button" onClick={signOut}>
            Sign out
          </button>
        </div>
      </div>
    </>
  );
}
