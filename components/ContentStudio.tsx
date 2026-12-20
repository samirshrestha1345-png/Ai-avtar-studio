'use client';

import { useState } from 'react';
import type { ContentPack } from '@/lib/content';
import type { Platform } from '@/lib/types';

type Tone = 'educational' | 'bold' | 'friendly';

export function ContentStudio() {
  const [topic, setTopic] = useState('');
  const [audience, setAudience] = useState('');
  const [platform, setPlatform] = useState<Platform>('youtube');
  const [tone, setTone] = useState<Tone>('educational');
  const [pack, setPack] = useState<ContentPack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function generate() {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const res = await fetch('/api/content/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, audience, platform, tone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Generation failed.');
      setPack(data as ContentPack);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Generation failed.');
    } finally {
      setBusy(false);
    }
  }

  /** Saves the chosen hook as a DRAFT. It is not published or submitted automatically. */
  async function saveAsDraft(kind: 'hook' | 'script' | 'caption', text: string, title: string) {
    setError(null);
    const res = await fetch('/api/drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        kind,
        body: text,
        platform,
        hashtags: pack?.hashtags ?? [],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? 'Could not save draft.');
      return;
    }
    setSaved(`Saved as draft: "${data.draft.title}". Submit it for review in Drafts & Approval.`);
  }

  return (
    <div className="grid two">
      <div className="card stack">
        <h2>Brief</h2>
        <label htmlFor="topic">Topic</label>
        <input id="topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. budgeting for beginners" maxLength={120} />

        <label htmlFor="audience">Audience</label>
        <input id="audience" value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="e.g. first-time earners in Nepal" maxLength={120} />

        <label htmlFor="platform">Platform</label>
        <select id="platform" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
          <option value="youtube">YouTube</option>
          <option value="tiktok">TikTok</option>
          <option value="instagram">Instagram</option>
          <option value="facebook">Facebook</option>
        </select>

        <label htmlFor="tone">Tone</label>
        <select id="tone" value={tone} onChange={(e) => setTone(e.target.value as Tone)}>
          <option value="educational">Educational</option>
          <option value="bold">Bold</option>
          <option value="friendly">Friendly</option>
        </select>

        <div className="row">
          <button onClick={generate} disabled={busy || !topic || !audience}>
            {busy ? 'Generating...' : 'Generate ideas'}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </div>

      <div className="card stack">
        <h2>Output</h2>
        {!pack && <p className="muted">Fill the brief and tap Generate. Results appear here.</p>}
        {pack && (
          <>
            <div className="notice">{pack.note}</div>

            <h2 style={{ marginTop: 16 }}>Video hooks</h2>
            {pack.hooks.map((h, i) => (
              <div key={i} className="stack">
                <pre className="body">{h}</pre>
                <button className="secondary" onClick={() => saveAsDraft('hook', h, `Hook ${i + 1}`)}>
                  Save hook as draft
                </button>
              </div>
            ))}

            <h2 style={{ marginTop: 16 }}>Script outline</h2>
            <pre className="body">{pack.scriptOutline.join('\n')}</pre>
            <button className="secondary" onClick={() => saveAsDraft('script', pack.scriptOutline.join('\n'), 'Script outline')}>
              Save script as draft
            </button>

            <h2 style={{ marginTop: 16 }}>Captions</h2>
            {pack.captions.map((c, i) => (
              <div key={i} className="stack">
                <pre className="body">{c}</pre>
                <button className="secondary" onClick={() => saveAsDraft('caption', c, `Caption ${i + 1}`)}>
                  Save caption as draft
                </button>
              </div>
            ))}

            <h2 style={{ marginTop: 16 }}>Hashtags</h2>
            <p className="muted">{pack.hashtags.join(' ')}</p>

            {saved && <p className="badge ok">{saved}</p>}
          </>
        )}
      </div>
    </div>
  );
}
