import { useState } from 'react';
import { Search, UsersRound } from 'lucide-react';
import { ErrorMessage, Field, PageHeader, Success } from '../components/UI';
import { api } from '../lib/api';

const roleLabels = { reporter: 'Reporter', maintenance: 'Maintenance' };

export function StaffAccounts() {
  const [email, setEmail] = useState('');
  const [account, setAccount] = useState(null);
  const [role, setRole] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function findAccount(event) {
    event.preventDefault();
    setBusy('lookup');
    setError('');
    setMessage('');
    setAccount(null);
    try {
      const result = await api('/staff/accounts/lookup', { method: 'POST', body: { email } });
      setAccount(result.account);
      setRole(result.account.role);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy('');
    }
  }

  async function saveRole(event) {
    event.preventDefault();
    setBusy('save');
    setError('');
    setMessage('');
    try {
      const result = await api(`/staff/accounts/${account.id}/role`, {
        method: 'PATCH',
        body: { role, expectedRole: account.role },
      });
      setAccount(result.account);
      setRole(result.account.role);
      setMessage(result.message);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <PageHeader
        title="Staff accounts"
        description="Give registered teammates Maintenance access so you can assign them reports."
      />
      <Success message={message} />
      <ErrorMessage message={error} />
      <div className="profile-grid">
        <form className="panel profile-form" onSubmit={findAccount}>
          <Search size={28} aria-hidden="true" />
          <h2>Find an account</h2>
          <Field label="Registered email" hint="Ask your teammate to register in CampusFix first.">
            <input
              type="email"
              autoComplete="off"
              value={email}
              maxLength={190}
              required
              disabled={Boolean(busy)}
              onChange={(event) => {
                setEmail(event.target.value);
                setAccount(null);
                setMessage('');
                setError('');
              }}
            />
          </Field>
          <button className="button primary" disabled={Boolean(busy)}>
            {busy === 'lookup' ? 'Finding account…' : 'Find account'}
          </button>
        </form>
        {account && (
          <form className="panel profile-form" onSubmit={saveRole}>
            <UsersRound size={28} aria-hidden="true" />
            <h2>{account.name}</h2>
            <p className="muted">{account.email}</p>
            <p>
              Current role <strong>{roleLabels[account.role]}</strong>
            </p>
            <Field
              label="New role"
              hint="Changing the role signs this person out of all active sessions."
            >
              <select
                value={role}
                onChange={(event) => setRole(event.target.value)}
                disabled={Boolean(busy)}
              >
                {Object.entries(roleLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <button className="button primary" disabled={Boolean(busy) || role === account.role}>
              {busy === 'save' ? 'Saving…' : 'Save role'}
            </button>
          </form>
        )}
      </div>
    </>
  );
}
