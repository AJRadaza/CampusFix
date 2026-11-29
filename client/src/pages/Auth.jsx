import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck, Leaf } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { Logo, Field, ErrorMessage, Success } from '../components/UI';
export default function Auth({ mode = 'login' }) {
  const register = mode === 'register',
    forgot = mode === 'forgot',
    reset = mode === 'reset';
  const { signIn, expired } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [busy, setBusy] = useState(false),
    [visible, setVisible] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (register && data.password !== data.confirmPassword)
        throw new Error('Your passwords do not match.');
      if (register) {
        const result = await api('/auth/register', {
          method: 'POST',
          body: {
            name: data.name,
            email: data.email,
            password: data.password,
            consent: data.consent === 'on',
          },
        });
        signIn(result);
        navigate('/app');
      } else if (forgot || reset) {
        const result = await api(forgot ? '/auth/forgot-password' : '/auth/reset-password', {
          method: 'POST',
          body: forgot
            ? { email: data.email }
            : { token: params.get('token') || '', password: data.password },
        });
        setSuccess(result.message);
      } else {
        const result = await api('/auth/login', {
          method: 'POST',
          body: { email: data.email, password: data.password },
        });
        signIn(result);
        navigate('/app');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const title = register
    ? 'A better campus starts with you.'
    : forgot
      ? 'Let’s get you back in.'
      : reset
        ? 'Choose a new password.'
        : 'Welcome back.';
  return (
    <div className="auth-page">
      <section className="auth-story">
        <Logo />
        <div>
          <p className="eyebrow">FOR A CAMPUS THAT CARES</p>
          <h1>
            Small fixes.
            <br />
            Stronger
            <br />
            <em>community.</em>
          </h1>
          <p>A flickering light. A leaking tap. A little attention can make a real difference.</p>
          <div className="auth-promise">
            <ShieldCheck />
            <span>
              One report. Clear progress.
              <br />A campus that works for everyone.
            </span>
          </div>
        </div>
        <span className="auth-campus">
          <Leaf size={17} /> Cebu Technological University · Argao Campus
        </span>
      </section>
      <main id="main-content" className="auth-main">
        <Link className="back-link" to="/">
          Back to CampusFix
        </Link>
        <div className="auth-form-wrap">
          <p className="eyebrow">{register ? 'JOIN THE COMMUNITY' : 'YOUR CAMPUS WORKSPACE'}</p>
          <h2>{title}</h2>
          <p className="muted">
            {register
              ? 'Create an account to report issues and follow their progress.'
              : forgot
                ? 'Enter your account email to request a secure reset link.'
                : reset
                  ? 'Use a unique password with at least 12 characters.'
                  : 'Sign in to keep your campus moving forward.'}
          </p>
          {expired && <ErrorMessage message="Your session ended. Please sign in again." />}
          <ErrorMessage message={error} />
          <Success message={success} />
          {!success && (
            <form onSubmit={submit}>
              {register && (
                <Field label="Full name">
                  <input
                    autoComplete="name"
                    name="name"
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="Your full name"
                  />
                </Field>
              )}
              {!reset && (
                <Field label="Email address">
                  <input
                    autoComplete="email"
                    name="email"
                    type="email"
                    required
                    maxLength={190}
                    placeholder="you@example.edu"
                  />
                </Field>
              )}
              {!forgot && (
                <Field
                  label="Password"
                  hint={
                    register || reset ? '12–72 characters. Avoid reusing passwords.' : undefined
                  }
                >
                  <div className="password-input">
                    <input
                      autoComplete={register || reset ? 'new-password' : 'current-password'}
                      name="password"
                      type={visible ? 'text' : 'password'}
                      required
                      minLength={register || reset ? 12 : 1}
                      maxLength={72}
                      placeholder="Enter your password"
                    />
                    <button
                      className="icon-button"
                      type="button"
                      onClick={() => setVisible(!visible)}
                      aria-label={visible ? 'Hide password' : 'Show password'}
                    >
                      {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </Field>
              )}
              {register && (
                <Field label="Confirm password">
                  <input
                    autoComplete="new-password"
                    name="confirmPassword"
                    type={visible ? 'text' : 'password'}
                    required
                    minLength={12}
                    maxLength={72}
                    placeholder="Enter it once more"
                  />
                </Field>
              )}
              {register && (
                <label className="checkbox-label">
                  <input name="consent" type="checkbox" required />
                  <span>
                    I agree to the{' '}
                    <Link to="/privacy" target="_blank" rel="noreferrer">
                      privacy notice
                    </Link>
                    . My account is created as a reporter.
                  </span>
                </label>
              )}
              {!register && !forgot && !reset && (
                <Link className="forgot-link" to="/forgot-password">
                  Forgot password?
                </Link>
              )}
              <button className="button primary full-width" disabled={busy}>
                {busy
                  ? 'Please wait…'
                  : register
                    ? 'Create my account'
                    : forgot
                      ? 'Send reset link'
                      : reset
                        ? 'Save new password'
                        : 'Sign in'}
              </button>
            </form>
          )}
          <p className="auth-switch">
            {register ? (
              <>
                Already part of the community? <Link to="/login">Sign in</Link>
              </>
            ) : forgot || reset ? (
              <Link to="/login">Return to sign in</Link>
            ) : (
              <>
                New to CampusFix? <Link to="/register">Create an account</Link>
              </>
            )}
          </p>
          {!register && !forgot && !reset && (
            <p className="auth-footnote">
              Shared device? Your session stays in this tab’s memory. Refreshing or closing it signs
              you out.
            </p>
          )}
        </div>
        <p className="auth-bottom">Your campus. Your voice. Your impact.</p>
      </main>
    </div>
  );
}
