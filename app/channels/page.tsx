import { getChannelStatuses } from '@/lib/channels';
import { YouTubeConnector } from '@/components/YouTubeConnector';

export const dynamic = 'force-dynamic';

export default async function ChannelsPage({
  searchParams,
}: {
  searchParams: Promise<{ youtube?: string }>;
}) {
  const { youtube } = await searchParams;
  const channels = await getChannelStatuses();

  const flashMessages: Record<string, string> = {
    linked: 'YouTube account linked. Run a connection test below.',
    denied: 'YouTube link was cancelled.',
    state_mismatch: 'Link failed the security check. Please try again.',
    exchange_failed: 'Google did not accept the link. Please try again.',
    not_configured: 'YouTube is not configured on the server yet.',
  };

  return (
    <>
      <h1>Social Channels</h1>
      <p className="sub">Secret keys and tokens stay on the server. Only connection status is shown here.</p>

      {youtube && flashMessages[youtube] && <p className="notice">{flashMessages[youtube]}</p>}

      <div className="grid two">
        {channels.map((c) => (
          <div key={c.platform} className="card stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b>{c.label}</b>
              <span className={`badge ${c.connected ? 'ok' : 'warn'}`}>
                {c.connected ? 'Connected' : c.linked ? 'Linked, not configured' : 'Not connected'}
              </span>
            </div>
            <p className="muted">Server variables: {c.requiredEnv.join(', ')} ({c.configured ? 'set' : 'missing'})</p>

            {c.platform === 'youtube' ? (
              <YouTubeConnector configured={c.configured} linked={c.linked} />
            ) : (
              <p className="muted">Connector not built yet. Planned for a later phase.</p>
            )}
            <p className="muted">Publishing: not available yet (upload is planned for Phase 3).</p>
          </div>
        ))}
      </div>
    </>
  );
}
