import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { authClient, getAuthErrorMessage } from './client';
import './styles.css';

interface PublicClient {
  client_name?: string;
}

function getRedirectDetails(redirectUri: string | null): { host: string; isLoopback: boolean } {
  if (!redirectUri) return { host: 'Not provided', isLoopback: false };
  try {
    const url = new URL(redirectUri);
    return {
      host: url.host,
      isLoopback: ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    };
  } catch {
    return { host: 'Invalid redirect address', isLoopback: false };
  }
}

function ConsentPage() {
  const params = new URLSearchParams(window.location.search);
  const clientId = params.get('client_id') ?? '';
  const scopes = (params.get('scope') ?? '').split(/\s+/).filter(Boolean);
  const resource = params.get('resource');
  const redirect = getRedirectDetails(params.get('redirect_uri'));
  const [client, setClient] = useState<PublicClient | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    const loadClient = async () => {
      if (!clientId) {
        setError('This authorization request is missing its client identifier.');
        return;
      }
      try {
        const { data, error: clientError } = await authClient.oauth2.publicClient({
          query: { client_id: clientId }
        });
        if (clientError) throw clientError;
        if (active) setClient(data);
      } catch (clientError) {
        if (active) {
          setError(getAuthErrorMessage(clientError, 'Unable to verify the requesting application.'));
        }
      }
    };

    void loadClient();
    return () => {
      active = false;
    };
  }, [clientId]);

  async function answer(accept: boolean) {
    setBusy(true);
    setError('');
    try {
      const { error: consentError } = await authClient.oauth2.consent({ accept });
      if (consentError) throw consentError;
    } catch (consentError) {
      setError(getAuthErrorMessage(consentError, 'Unable to complete this authorization request.'));
      setBusy(false);
    }
  }

  return (
    <main className="auth-card">
      <p className="auth-eyebrow">ORBIT DESKTOP</p>
      <h1>Review access</h1>
      <p className="auth-copy">
        <strong>{client?.client_name ?? (clientId ? 'Orbit Desktop Development' : 'Unknown application')}</strong>
        {' '}is requesting access to your Orbit account.
      </p>
      <dl className="auth-details">
        <dt>Requested permissions</dt>
        <dd>{scopes.length ? scopes.join(', ') : 'No scopes listed'}</dd>
        <dt>API resource</dt>
        <dd>{resource ?? 'Not specified'}</dd>
        <dt>Return address</dt>
        <dd>{redirect.host}</dd>
      </dl>
      {redirect.isLoopback && (
        <p className="auth-warning">Orbit will receive the authorization response on this device.</p>
      )}
      {error && <p className="auth-error" role="alert">{error}</p>}
      <div className="auth-actions">
        <button className="secondary" type="button" disabled={busy || !client} onClick={() => void answer(false)}>
          Deny
        </button>
        <button className="primary" type="button" disabled={busy || !client} onClick={() => void answer(true)}>
          {busy ? 'Processing…' : 'Allow'}
        </button>
      </div>
      <p className="auth-footnote">Only approve requests you started in Orbit.</p>
    </main>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<ConsentPage />);
