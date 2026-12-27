import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { authClient, getAuthErrorMessage, hasStatus } from './client';
import './styles.css';

type Mode = 'sign-in' | 'sign-up';
type Step = 'credentials' | 'verify-email';

function LoginPage() {
  const [mode, setMode] = useState<Mode>('sign-in');
  const [step, setStep] = useState<Step>('credentials');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);

  const params = new URLSearchParams(window.location.search);
  const isOAuthRequest = params.has('client_id');
  const prompt = params.get('prompt') ?? '';
  const mustAuthenticateAgain = /\b(login|create)\b/.test(prompt);

  useEffect(() => {
    let active = true;

    const resumeAuthorization = async () => {
      try {
        const { data, error: sessionError } = await authClient.getSession();
        if (sessionError) throw sessionError;
        if (!active) return;
        if (data?.user && isOAuthRequest && !mustAuthenticateAgain) {
          const { error: continueError } = await authClient.oauth2.continue({ selected: true });
          if (continueError) throw continueError;
          return;
        }
        setChecking(false);
        if (!isOAuthRequest) {
          setError('Start sign-in from Orbit so this request can be securely resumed.');
        } else if (data?.user && mustAuthenticateAgain) {
          setMessage('Sign in again to continue this request.');
        }
      } catch (authError) {
        if (!active) return;
        if (isOAuthRequest && hasStatus(authError, 400)) {
          setError('This sign-in request has expired. Return to Orbit and try again.');
        } else {
          setError(getAuthErrorMessage(authError, 'Unable to check your Neon Auth session.'));
        }
        setChecking(false);
      }
    };

    void resumeAuthorization();
    return () => {
      active = false;
    };
  }, [isOAuthRequest, mustAuthenticateAgain]);

  async function continueAuthorization() {
    const { data, error: sessionError } = await authClient.getSession();
    if (sessionError) throw sessionError;
    if (!data?.user) throw new Error('Your email is verified. Sign in to continue.');
    const { error: continueError } = await authClient.oauth2.continue({ selected: true });
    if (continueError) throw continueError;
  }

  async function submitCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');

    try {
      const form = new FormData(event.currentTarget);
      const password = String(form.get('password') ?? '');
      if (mode === 'sign-up') {
        const { error: signUpError } = await authClient.signUp.email({
          email,
          password,
          name: String(form.get('name') ?? '').trim() || email
        });
        if (signUpError) throw signUpError;

        const { error: sendError } = await authClient.emailOtp.sendVerificationOtp({
          email,
          type: 'email-verification'
        });
        if (sendError) throw sendError;
        setStep('verify-email');
        setMessage('Enter the verification code sent to your email.');
        return;
      }

      const { data, error: signInError } = await authClient.signIn.email({ email, password });
      if (signInError) throw signInError;
      if (data?.redirect) return;
      await continueAuthorization();
    } catch (authError) {
      setError(getAuthErrorMessage(authError, 'Unable to complete sign-in.'));
    } finally {
      setBusy(false);
    }
  }

  async function verifyEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      const form = new FormData(event.currentTarget);
      const otp = String(form.get('otp') ?? '').trim();
      const { error: verifyError } = await authClient.emailOtp.verifyEmail({ email, otp });
      if (verifyError) throw verifyError;
      await continueAuthorization();
    } catch (authError) {
      setError(getAuthErrorMessage(authError, 'Unable to verify this email address.'));
    } finally {
      setBusy(false);
    }
  }

  async function resendVerificationCode() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { error: sendError } = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: 'email-verification'
      });
      if (sendError) throw sendError;
      setMessage('A new verification code has been sent.');
    } catch (authError) {
      setError(getAuthErrorMessage(authError, 'Unable to resend the verification code.'));
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    setBusy(true);
    setError('');
    try {
      const { error: signInError } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: window.location.href
      });
      if (signInError) throw signInError;
    } catch (authError) {
      setError(getAuthErrorMessage(authError, 'Unable to continue with Google.'));
      setBusy(false);
    }
  }

  if (checking) {
    return <main className="auth-card"><p role="status">Checking your secure session…</p></main>;
  }

  return (
    <main className="auth-card">
      <p className="auth-eyebrow">ORBIT DESKTOP</p>
      <h1>{step === 'verify-email' ? 'Verify your email' : 'Continue to Orbit'}</h1>
      <p className="auth-copy">
        {step === 'verify-email'
          ? `Enter the six-digit code sent to ${email}.`
          : 'Sign in securely to continue the authorization request.'}
      </p>

      {step === 'verify-email' ? (
        <form onSubmit={verifyEmail}>
          <label>
            Verification code
            <input name="otp" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} />
          </label>
          <button className="primary" type="submit" disabled={busy}>
            {busy ? 'Verifying…' : 'Verify email'}
          </button>
          <button className="secondary" type="button" disabled={busy} onClick={() => void resendVerificationCode()}>
            Resend code
          </button>
        </form>
      ) : (
        <>
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button type="button" role="tab" aria-selected={mode === 'sign-in'} onClick={() => { setMode('sign-in'); setError(''); }}>
              Sign in
            </button>
            <button type="button" role="tab" aria-selected={mode === 'sign-up'} onClick={() => { setMode('sign-up'); setError(''); }}>
              Create account
            </button>
          </div>
          <form onSubmit={submitCredentials}>
            {mode === 'sign-up' && (
              <label>
                Name
                <input name="name" autoComplete="name" maxLength={200} />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                required
                minLength={mode === 'sign-up' ? 8 : undefined}
              />
            </label>
            <button className="primary" type="submit" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'sign-up' ? 'Create account' : 'Sign in'}
            </button>
          </form>
          <div className="auth-divider"><span>or</span></div>
          <button className="secondary" type="button" disabled={busy} onClick={() => void signInWithGoogle()}>
            Continue with Google
          </button>
        </>
      )}

      {message && <p className="auth-message" role="status">{message}</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      <p className="auth-footnote">Orbit never receives your password or OAuth tokens in its renderer.</p>
    </main>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<LoginPage />);
