import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import { getAuthErrorMessage } from '../services/auth-workflows.cjs';

type AuthMode = 'sign-in' | 'sign-up';
type AuthStep = 'credentials' | 'verify-email';

interface NeonAuthPanelProps {
  onAuthenticated: () => Promise<void>;
  authError?: string | null;
}

export function NeonAuthPanel({ onAuthenticated, authError }: NeonAuthPanelProps) {
  const [mode, setMode] = useState<AuthMode>('sign-in');
  const [step, setStep] = useState<AuthStep>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'error' | 'info' | 'success' } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authError) setMessage({ text: authError, tone: 'error' });
  }, [authError]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const signingUp = mode === 'sign-up';
    if (!window.orbitBridge) {
      setMessage({
        text: 'Orbit authentication is unavailable. Restart the desktop app and try again.',
        tone: 'error'
      });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await window.orbitBridge.authenticateEmail(mode, {
        email,
        password,
        name: name || email
      });
      if (result.status === 'authenticated') {
        await onAuthenticated();
        setMessage({
          text: `Signed in as ${result.user?.email ?? email}.`,
          tone: 'success'
        });
      } else if (result.status === 'verification-required') {
        setPassword('');
        setVerificationCode('');
        setStep('verify-email');
        setMessage({ text: 'Enter the verification code sent to your email.', tone: 'info' });
      } else if (signingUp) {
        setPassword('');
        setMode('sign-in');
        setMessage({
          text: 'Your account was created. Sign in to continue.',
          tone: 'info'
        });
      } else {
        setMessage({
          text: 'Orbit authentication did not establish a session. Please try signing in again.',
          tone: 'error'
        });
      }
    } catch (error) {
      setMessage({
        text: getAuthErrorMessage(
          error,
          `Unable to ${signingUp ? 'create the account' : 'sign in'}. Check the auth service and your network connection.`
        ),
        tone: 'error'
      });
    } finally {
      setBusy(false);
    }
  };

  const verifyEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!window.orbitBridge) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await window.orbitBridge.verifyEmailCode(email, verificationCode.trim());
      if (result.status === 'authenticated') {
        await onAuthenticated();
        setMessage({ text: `Email verified for ${result.user?.email ?? email}.`, tone: 'success' });
      } else {
        setStep('credentials');
        setMode('sign-in');
        setPassword('');
        setVerificationCode('');
        setMessage({ text: 'Email verified. Sign in to continue.', tone: 'success' });
      }
    } catch (error) {
      setMessage({
        text: getAuthErrorMessage(error, 'Unable to verify this code. Check it and try again.'),
        tone: 'error'
      });
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    if (!window.orbitBridge) return;
    setBusy(true);
    setMessage(null);
    try {
      await window.orbitBridge.resendEmailVerificationCode(email);
      setMessage({ text: 'A new verification code has been sent.', tone: 'info' });
    } catch (error) {
      setMessage({
        text: getAuthErrorMessage(error, 'Unable to resend the verification code. Try again later.'),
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
          <span>Secure sign-in with email</span>
        </div>
        <div className="welcome-auth-orbit-decoration" aria-hidden="true">
          <span />
          <i />
        </div>
      </aside>

      <div className="welcome-auth-main">
        <div className="welcome-auth-top">
          {step === 'verify-email' ? (
            <button
              type="button"
              className="welcome-auth-back"
              disabled={busy}
              onClick={() => {
                setStep('credentials');
                setMode('sign-in');
                setMessage(null);
              }}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Back to sign in</span>
            </button>
          ) : (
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
          )}
        </div>

        <span className="welcome-auth-step">
          {step === 'verify-email' ? 'EMAIL VERIFICATION' : mode === 'sign-in' ? 'WELCOME BACK' : 'GET STARTED'}
        </span>
        <h2 id="welcome-auth-title">
          {step === 'verify-email'
            ? 'Verify your email'
            : mode === 'sign-in' ? 'Sign in to Orbit' : 'Create your Orbit account'}
        </h2>
        <p className="welcome-auth-description">
          {step === 'verify-email'
            ? `Enter the one-time code sent to ${email}.`
            : mode === 'sign-in'
              ? 'Sign in to continue where you left off.'
              : 'Create a fresh Orbit account with email and a verification code.'}
        </p>

        {step === 'verify-email' ? (
          <form className="welcome-auth-form" onSubmit={verifyEmail}>
            <label className="welcome-auth-field" htmlFor="orbit-email-verification-code">
              <span>Verification code</span>
              <span className="welcome-auth-control">
                <ShieldCheck size={15} aria-hidden="true" />
                <input
                  id="orbit-email-verification-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={6}
                  pattern="[0-9]{6}"
                  placeholder="Enter your code"
                  value={verificationCode}
                  onChange={(event) => setVerificationCode(event.target.value)}
                />
              </span>
            </label>
            <button className="welcome-auth-submit" type="submit" disabled={busy}>
              <span>{busy ? 'Verifying…' : 'Verify email'}</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button className="welcome-auth-resend" type="button" disabled={busy} onClick={() => void resendCode()}>
              Resend verification code
            </button>
            {message && (
              <p className={`welcome-auth-message ${message.tone}`} role="status">
                {message.text}
              </p>
            )}
          </form>
        ) : (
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
        )}

        <p className="welcome-auth-footer">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>Your credentials are handled by the secure auth service and are not saved by Orbit.</span>
        </p>
      </div>
    </section>
  );
}
