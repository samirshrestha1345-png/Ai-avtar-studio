import { getChannelStatuses } from '@/lib/channels';

export const dynamic = 'force-dynamic';

export default function ChannelsPage() {
  const channels = getChannelStatuses();
  return (
    <>
      <h1>Social Channels</h1>
      <p className="sub">Connection status only. Secret keys stay on the server and are never shown here.</p>

      <div className="grid two">
        {channels.map((c) => (
          <div key={c.platform} className="card stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b>{c.label}</b>
              <span className={`badge ${c.connected ? 'ok' : 'warn'}`}>
                {c.connected ? 'Connected' : 'Not connected'}
              </span>
            </div>
            <p className="muted">
              Needs server variables: {c.requiredEnv.join(', ')}
            </p>
            <p className="muted">Publishing: not available yet. The API connector is not built.</p>
          </div>
        ))}
      </div>
    </>
  );
}
