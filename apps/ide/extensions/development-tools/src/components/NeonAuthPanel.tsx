import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import { neonAuth } from '../services/neonAuth';

type AuthMode = 'sign-in' | 'sign-up';

interface NeonAuthPanelProps {
  onBackHome: () => void;
}

export function NeonAuthPanel({ onBackHome }: NeonAuthPanelProps) {
  const [mode, setMode] = useState<AuthMode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'error' | 'info' | 'success' } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const signingUp = mode === 'sign-up';
    if (!neonAuth) {
      setMessage({
        text: 'Neon Auth is not configured. Set NEON_AUTH_BASE_URL in the repository-root .env before building Orbit.',
        tone: 'error'
      });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const { data, error } = signingUp
        ? await neonAuth.signUp.email({ email, password, name: name || email })
        : await neonAuth.signIn.email({ email, password });
      setMessage(error
        ? { text: error.message || `Unable to ${signingUp ? 'create the account' : 'sign in'}. Try again.`, tone: 'error' }
        : !signingUp
          ? { text: `Signed in as ${data?.user?.email ?? email}.`, tone: 'success' }
          : data?.user
          ? { text: `Account created for ${data.user.email ?? email}.`, tone: 'success' }
          : { text: 'Check your email to finish signing up.', tone: 'info' });
    } catch (error) {
      setMessage({
        text: error instanceof Error && error.message
          ? error.message
          : `Unable to ${signingUp ? 'create the account' : 'sign in'}. Check the Neon Auth URL and your network connection.`,
        tone: 'error'
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="welcome-auth" aria-labelledby="welcome-auth-title">
      <aside className="welcome-auth-aside">
        <div className="welcome-auth-orbit-mark" aria-hidden="true">
          <Sparkles size={23} strokeWidth={1.7} />
        </div>
        <span className="welcome-auth-eyebrow">YOUR NEXT CHAPTER</span>
        <h2>Make room for your next big idea.</h2>
        <p>A focused space to practice, build, and get better at code.</p>
        <div className="welcome-auth-security">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>Secure sign-in and account creation with Neon Auth</span>
        </div>
        <div className="welcome-auth-orbit-decoration" aria-hidden="true">
          <span />
          <i />
        </div>
      </aside>

      <div className="welcome-auth-main">
        <div className="welcome-auth-top">
          <button type="button" className="welcome-auth-back" onClick={onBackHome}>
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Back to home</span>
          </button>
          <div className="welcome-auth-mode" role="tablist" aria-label="Authentication options">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'sign-in'}
              disabled={busy}
              onClick={() => {
                setMode('sign-in');
                setMessage(null);
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'sign-up'}
              disabled={busy}
              onClick={() => {
                setMode('sign-up');
                setMessage(null);
              }}
            >
              Create account
            </button>
          </div>
        </div>

        <span className="welcome-auth-step">{mode === 'sign-in' ? 'WELCOME BACK' : 'GET STARTED'}</span>
        <h2 id="welcome-auth-title">{mode === 'sign-in' ? 'Sign in to Orbit' : 'Create your Orbit account'}</h2>
        <p className="welcome-auth-description">
          {mode === 'sign-in'
            ? 'Sign in to continue where you left off.'
            : 'Your account details are managed securely by Neon Auth.'}
        </p>

        <form className="welcome-auth-form" onSubmit={submit}>
          {mode === 'sign-up' && (
            <label className="welcome-auth-field" htmlFor="orbit-signup-name">
              <span>Name <span className="welcome-auth-optional">Optional</span></span>
              <span className="welcome-auth-control">
                <UserRound size={15} aria-hidden="true" />
                <input
                  id="orbit-signup-name"
                  autoComplete="name"
                  placeholder="Your name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </span>
            </label>
          )}

          <label className="welcome-auth-field" htmlFor="orbit-signup-email">
            <span>Email address</span>
            <span className="welcome-auth-control">
              <Mail size={15} aria-hidden="true" />
              <input
                id="orbit-signup-email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </span>
          </label>

          <label className="welcome-auth-field welcome-auth-password-field" htmlFor="orbit-signup-password">
            <span>Password</span>
            <span className="welcome-auth-control">
              <LockKeyhole size={15} aria-hidden="true" />
              <input
                id="orbit-signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                aria-describedby={mode === 'sign-up' ? 'orbit-signup-password-hint' : undefined}
                required
                minLength={mode === 'sign-up' ? 8 : undefined}
                placeholder={mode === 'sign-up' ? 'At least 8 characters' : 'Enter your password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                type="button"
                className="welcome-auth-password-toggle"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
            {mode === 'sign-up' && (
              <span id="orbit-signup-password-hint" className="welcome-auth-hint">Use at least 8 characters.</span>
            )}
          </label>

          <button className="welcome-auth-submit" type="submit" disabled={busy}>
            <span>
              {busy
                ? mode === 'sign-in' ? 'Signing in…' : 'Creating your account…'
                : mode === 'sign-in' ? 'Sign in' : 'Create account'}
            </span>
            <ArrowRight size={17} aria-hidden="true" />
          </button>

          {message && (
            <p className={`welcome-auth-message ${message.tone}`} role="status">
              {message.text}
            </p>
          )}
        </form>

        <p className="welcome-auth-footer">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>Your password is handled by Neon Auth, not stored in Orbit.</span>
        </p>
      </div>
    </section>
  );
}
