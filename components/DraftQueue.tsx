'use client';

import { useState, useTransition } from 'react';
import type { Draft } from '@/lib/types';

const STATUS_CLASS: Record<string, string> = {
  draft: '',
  pending_review: 'warn',
  approved: 'ok',
  rejected: 'danger',
  published: 'accent',
};

export function DraftQueue({ initial }: { initial: Draft[] }) {
  const [drafts, setDrafts] = useState<Draft[]>(initial);
  const [approver, setApprover] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function act(id: string, body: Record<string, unknown>) {
    setMessage(null);
    const res = await fetch(`/api/drafts/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error ?? 'Action failed.');
      return;
    }
    setDrafts((prev) => prev.map((d) => (d.id === id ? data.draft : d)));
  }

  /** Publish always goes through the server gate. The UI never decides on its own. */
  async function tryPublish(id: string) {
    setMessage(null);
    const res = await fetch(`/api/drafts/${id}/publish`, { method: 'POST' });
    const data = await res.json();
    setMessage(data.reason ?? (data.published ? 'Published.' : 'Publish refused.'));
  }

  if (drafts.length === 0) {
    return <p className="muted">No drafts yet. Create some in AI Content.</p>;
  }

  return (
    <div className="stack">
      <div className="card stack">
        <label htmlFor="approver">Reviewer name (required to approve)</label>
        <input
          id="approver"
          value={approver}
          onChange={(e) => setApprover(e.target.value)}
          placeholder="Your name"
          maxLength={80}
        />
        {message && <p className="notice">{message}</p>}
      </div>

      {drafts.map((d) => (
        <div key={d.id} className="card stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <b>{d.title}</b>
            <span className={`badge ${STATUS_CLASS[d.status] ?? ''}`}>{d.status}</span>
          </div>
          <div className="muted">
            {d.kind} {d.platform ? `- ${d.platform}` : ''}
          </div>
          <pre className="body">{d.body}</pre>
          {d.hashtags.length > 0 && <p className="muted">{d.hashtags.join(' ')}</p>}
          {d.approvedBy && <p className="muted">Approved by {d.approvedBy}</p>}

          <div className="row">
            {d.status === 'draft' && (
              <button className="secondary" disabled={pending} onClick={() => startTransition(() => act(d.id, { action: 'submit' }))}>
                Submit for review
              </button>
            )}
            {d.status === 'pending_review' && (
              <>
                <button
                  className="ok"
                  disabled={pending || !approver.trim()}
                  onClick={() => startTransition(() => act(d.id, { action: 'approve', approver: approver.trim() }))}
                >
                  Approve
                </button>
                <button
                  className="danger"
                  disabled={pending}
                  onClick={() => {
                    const note = window.prompt('Reason for rejection (required):');
                    if (note && note.trim()) startTransition(() => act(d.id, { action: 'reject', note: note.trim() }));
                  }}
                >
                  Reject
                </button>
              </>
            )}
            {d.status === 'rejected' && (
              <button className="secondary" disabled={pending} onClick={() => startTransition(() => act(d.id, { action: 'submit' }))}>
                Resubmit
              </button>
            )}
            {d.status === 'approved' && (
              <button className="secondary" onClick={() => tryPublish(d.id)}>
                Try to publish (gate check)
              </button>
            )}
          </div>

          <details>
            <summary className="muted">Audit history ({d.history.length})</summary>
            <ul className="clean">
              {d.history.map((h, i) => (
                <li key={i} className="muted">
                  {new Date(h.at).toLocaleString()} - {h.action}
                  {h.note ? `: ${h.note}` : ''}
                </li>
              ))}
            </ul>
          </details>
        </div>
      ))}
    </div>
  );
}
