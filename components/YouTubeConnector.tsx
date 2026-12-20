'use client';

import { useState } from 'react';

/**
 * YouTube connector controls. The browser only triggers server routes and
 * shows results. Tokens never reach this component.
 */
export function YouTubeConnector({ configured, linked }: { configured: boolean; linked: boolean }) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function test() {
    setBusy(true);
    setMessage(null);
    const res = await fetch('/api/channels/youtube/test', { method: 'POST' });
    const data = await res.json();
    setMessage(data.ok ? `Connected. Channel: ${data.channelTitle}` : `Test failed: ${data.reason}`);
    setBusy(false);
  }

  async function disconnect() {
    setBusy(true);
    await fetch('/api/channels/youtube/disconnect', { method: 'POST' });
    setMessage('Disconnected. Tokens removed from the server.');
    setBusy(false);
    window.location.reload();
  }

  if (!configured) {
    return (
      <p className="muted">
        Server setup needed: add YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET to .env.local, then restart the server.
      </p>
    );
  }

  return (
    <div className="stack">
      <div className="row">
        {!linked && (
          <a href="/api/auth/youtube">
            <button>Connect YouTube</button>
          </a>
        )}
        {linked && (
          <>
            <button className="ok" onClick={test} disabled={busy}>Test connection</button>
            <button className="danger" onClick={disconnect} disabled={busy}>Disconnect</button>
          </>
        )}
      </div>
      {message && <p className="notice">{message}</p>}
    </div>
  );
}
