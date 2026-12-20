'use client';

import { useState, useTransition } from 'react';
import type { Draft, Platform } from '@/lib/types';

const STATUS_CLASS: Record<string, string> = {
  draft: '',
  pending_review: 'warn',
  approved: 'ok',
  rejected: 'danger',
  published: 'accent',
};

interface EditForm {
  title: string;
  body: string;
  hashtags: string;
  platform: Platform | '';
}

export function DraftQueue({ initial }: { initial: Draft[] }) {
  const [drafts, setDrafts] = useState<Draft[]>(initial);
  const [approver, setApprover] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EditForm>({ title: '', body: '', hashtags: '', platform: '' });
  const [pending, startTransition] = useTransition();

  /** Runs an async action inside a transition without returning a promise to React. */
  function queue(task: () => Promise<unknown>) {
    startTransition(() => {
      void task();
    });
  }

  async function request(url: string, init: RequestInit): Promise<{ ok: boolean; data: Record<string, unknown> }> {
    try {
      const res = await fetch(url, init);
      const data = (await res.json()) as Record<string, unknown>;
      return { ok: res.ok, data };
    } catch {
      return { ok: false, data: { error: 'Network error. Nothing changed. Check your connection and try again.' } };
    }
  }

  async function act(id: string, body: Record<string, unknown>) {
    setMessage(null);
    const { ok, data } = await request(`/api/drafts/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!ok) {
      setMessage(String(data.error ?? 'Action failed.'));
      return false;
    }
    setDrafts((prev) => prev.map((d) => (d.id === id ? (data.draft as Draft) : d)));
    return true;
  }

  function startEdit(d: Draft) {
    setMessage(null);
    setEditingId(d.id);
    setForm({ title: d.title, body: d.body, hashtags: d.hashtags.join(' '), platform: d.platform ?? '' });
  }

  async function saveEdit(id: string) {
    const hashtags = form.hashtags
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith('#') ? t : `#${t}`));
    const ok = await act(id, {
      action: 'edit',
      title: form.title.trim(),
      body: form.body.trim(),
      hashtags,
      platform: form.platform === '' ? null : form.platform,
    });
    if (ok) {
      setEditingId(null);
      setMessage('Changes saved. The edit is recorded in the audit history.');
    }
  }

  async function remove(d: Draft) {
    if (!window.confirm(`Delete the draft "${d.title}"? This cannot be undone.`)) return;
    setMessage(null);
    const { ok, data } = await request(`/api/drafts/${d.id}`, { method: 'DELETE' });
    if (!ok) {
      setMessage(String(data.error ?? 'Delete failed.'));
      return;
    }
    setDrafts((prev) => prev.filter((x) => x.id !== d.id));
    if (editingId === d.id) setEditingId(null);
    setMessage('Draft deleted.');
  }

  async function reuse(d: Draft) {
    setMessage(null);
    const { ok, data } = await request(`/api/drafts/${d.id}/duplicate`, { method: 'POST' });
    if (!ok) {
      setMessage(String(data.error ?? 'Could not copy the draft.'));
      return;
    }
    setDrafts((prev) => [data.draft as Draft, ...prev]);
    setMessage('Copied as a new draft at the top of the list. The original is unchanged.');
  }

  /** Publish always goes through the server gate. The UI never decides on its own. */
  async function tryPublish(id: string) {
    setMessage(null);
    const { data } = await request(`/api/drafts/${id}/publish`, { method: 'POST' });
    setMessage(String(data.reason ?? (data.published ? 'Published.' : 'Publish refused.')));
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

      {drafts.map((d) => {
        const editable = d.status === 'draft' || d.status === 'rejected';
        const deletable = editable;
        const isEditing = editingId === d.id;

        return (
          <div key={d.id} className="card stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b>{d.title}</b>
              <span className={`badge ${STATUS_CLASS[d.status] ?? ''}`}>{d.status}</span>
            </div>
            <div className="muted">
              {d.kind} {d.platform ? `- ${d.platform}` : ''}
            </div>

            {isEditing ? (
              <div className="stack">
                <label htmlFor={`title-${d.id}`}>Title (max 150)</label>
                <input
                  id={`title-${d.id}`}
                  value={form.title}
                  maxLength={150}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
                <label htmlFor={`body-${d.id}`}>Text (max 10000)</label>
                <textarea
                  id={`body-${d.id}`}
                  value={form.body}
                  maxLength={10000}
                  onChange={(e) => setForm({ ...form, body: e.target.value })}
                />
                <label htmlFor={`tags-${d.id}`}>Hashtags (separate with spaces)</label>
                <input
                  id={`tags-${d.id}`}
                  value={form.hashtags}
                  onChange={(e) => setForm({ ...form, hashtags: e.target.value })}
                />
                <label htmlFor={`plat-${d.id}`}>Platform</label>
                <select
                  id={`plat-${d.id}`}
                  value={form.platform}
                  onChange={(e) => setForm({ ...form, platform: e.target.value as Platform | '' })}
                >
                  <option value="">None</option>
                  <option value="youtube">YouTube</option>
                  <option value="tiktok">TikTok</option>
                  <option value="instagram">Instagram</option>
                  <option value="facebook">Facebook</option>
                </select>
                <div className="row">
                  <button className="ok" disabled={pending || !form.title.trim() || !form.body.trim()} onClick={() => saveEdit(d.id)}>
                    Save changes
                  </button>
                  <button className="secondary" onClick={() => setEditingId(null)}>Cancel</button>
                </div>
              </div>
            ) : (
              <>
                <pre className="body">{d.body}</pre>
                {d.hashtags.length > 0 && <p className="muted">{d.hashtags.join(' ')}</p>}
              </>
            )}

            {d.approvedBy && <p className="muted">Approved by {d.approvedBy}</p>}

            {!isEditing && (
              <div className="row">
                {editable && (
                  <button className="secondary" disabled={pending} onClick={() => startEdit(d)}>
                    Edit
                  </button>
                )}
                <button className="secondary" disabled={pending} onClick={() => queue(() => reuse(d))}>
                  Reuse as new draft
                </button>
                {deletable && (
                  <button className="danger" disabled={pending} onClick={() => remove(d)}>
                    Delete
                  </button>
                )}
              </div>
            )}

            {!isEditing && (
              <div className="row">
                {d.status === 'draft' && (
                  <button className="secondary" disabled={pending} onClick={() => queue(() => act(d.id, { action: 'submit' }))}>
                    Submit for review
                  </button>
                )}
                {d.status === 'pending_review' && (
                  <>
                    <button
                      className="ok"
                      disabled={pending || !approver.trim()}
                      onClick={() => queue(() => act(d.id, { action: 'approve', approver: approver.trim() }))}
                    >
                      Approve
                    </button>
                    <button
                      className="danger"
                      disabled={pending}
                      onClick={() => {
                        const note = window.prompt('Reason for rejection (required):');
                        if (note && note.trim()) queue(() => act(d.id, { action: 'reject', note: note.trim() }));
                      }}
                    >
                      Reject
                    </button>
                  </>
                )}
                {d.status === 'rejected' && (
                  <button className="secondary" disabled={pending} onClick={() => queue(() => act(d.id, { action: 'submit' }))}>
                    Resubmit
                  </button>
                )}
                {d.status === 'approved' && (
                  <button className="secondary" onClick={() => tryPublish(d.id)}>
                    Try to publish (gate check)
                  </button>
                )}
              </div>
            )}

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
        );
      })}
    </div>
  );
}
