import Link from 'next/link';
import { listDrafts } from '@/lib/store';
import { getChannelStatuses } from '@/lib/channels';
import { AUTOMATIONS } from '@/lib/automations';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const drafts = await listDrafts();
  const channels = await getChannelStatuses();
  const count = (s: string) => drafts.filter((d) => d.status === s).length;
  const connected = channels.filter((c) => c.connected).length;

  return (
    <>
      <h1>Dashboard</h1>
      <p className="sub">Overview of drafts, approvals and channels. Nothing is published automatically.</p>

      <div className="grid stats" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="stat-value">{drafts.length}</div>
          <div className="stat-label">Total drafts</div>
        </div>
        <div className="card">
          <div className="stat-value">{count('pending_review')}</div>
          <div className="stat-label">Waiting for human approval</div>
        </div>
        <div className="card">
          <div className="stat-value">{count('approved')}</div>
          <div className="stat-label">Approved (not yet published)</div>
        </div>
        <div className="card">
          <div className="stat-value">{connected}/{channels.length}</div>
          <div className="stat-label">Channels connected</div>
        </div>
      </div>

      <div className="grid two">
        <div className="card stack">
          <h2>Quick start</h2>
          <ul className="clean">
            <li>Create hooks and scripts in <Link href="/content"><b>AI Content</b></Link>.</li>
            <li>Save ideas as drafts, then submit them for review.</li>
            <li>A named reviewer approves or rejects in <Link href="/drafts"><b>Drafts &amp; Approval</b></Link>.</li>
          </ul>
        </div>

        <div className="card stack">
          <h2>Automations</h2>
          <p className="muted">
            {AUTOMATIONS.length} automations defined. All are off. Each one only creates drafts for review.
          </p>
          <Link href="/automations"><span className="badge accent">Open automations</span></Link>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Recent drafts</h2>
        {drafts.length === 0 ? (
          <p className="muted">No drafts yet. Start in AI Content.</p>
        ) : (
          <ul className="clean">
            {drafts.slice(0, 5).map((d) => (
              <li key={d.id}>
                {d.title} <span className="badge">{d.status}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
