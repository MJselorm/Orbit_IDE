import React, { useEffect, useState } from 'react';
import { ArrowRight, Globe, ShieldCheck, Sparkles } from 'lucide-react';
import { getAuthErrorMessage } from '../services/auth-error-message';

type Message = { text: string; tone: 'error' | 'info' | 'success' } | null;

interface GoogleAuthPanelProps {
  featureLabel: string;
  sessionPersistenceAvailable: boolean;
  authError?: string | null;
}

function getBridge() {
  const bridge = window.orbitBridge;
  if (!bridge) throw new Error('Orbit authentication is unavailable. Restart the desktop app and try again.');
  return bridge;
}

export function GoogleAuthPanel({ featureLabel, sessionPersistenceAvailable, authError }: GoogleAuthPanelProps) {
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authError) setMessage({ text: authError, tone: 'error' });
  }, [authError]);

  const signInWithGoogle = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await getBridge().signInWithGoogle();
      setMessage({ text: 'Complete sign-in in your browser. Orbit will reopen when Google finishes.', tone: 'info' });
    } catch (error) {
      setMessage({ text: getAuthErrorMessage(error, 'Unable to start Google sign-in.'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="welcome-auth" aria-labelledby="welcome-auth-title">
      <aside className="welcome-auth-aside">
        <div className="welcome-auth-orbit-mark" aria-hidden="true"><Sparkles size={23} strokeWidth={1.7} /></div>
        <span className="welcome-auth-eyebrow">ORBIT ACCOUNT</span>
        <h2>Make room for your next big idea.</h2>
        <p>Use {featureLabel} and keep your learning progress with your account.</p>
        <div className="welcome-auth-security"><ShieldCheck size={16} aria-hidden="true" /><span>Protected by Google and Supabase</span></div>
        <div className="welcome-auth-orbit-decoration" aria-hidden="true"><span /><i /></div>
      </aside>

      <div className="welcome-auth-main">
        <span className="welcome-auth-step">ACCOUNT ACCESS</span>
        <h2 id="welcome-auth-title">Continue to Orbit</h2>
        <p className="welcome-auth-description">
          Sign in with Google or create an Orbit account. Your project and open files will stay right where they are.
        </p>
        {!sessionPersistenceAvailable && (
          <p className="welcome-auth-message info" role="status">
            This session will last until Orbit closes. Enable your operating-system keyring to keep it signed in after restart.
          </p>
        )}

        <div className="welcome-auth-form">
          <button className="welcome-auth-submit" type="button" disabled={busy} onClick={() => void signInWithGoogle()}>
            <Globe size={17} aria-hidden="true" />
            <span>{busy ? 'Opening Google…' : 'Continue with Google'}</span>
            <ArrowRight size={17} aria-hidden="true" />
          </button>
          {message && <p className={`welcome-auth-message ${message.tone}`} role="status">{message.text}</p>}
        </div>

        <p className="welcome-auth-footer"><ShieldCheck size={14} aria-hidden="true" /><span>Orbit never receives or stores your Google password.</span></p>
      </div>
    </section>
  );
}