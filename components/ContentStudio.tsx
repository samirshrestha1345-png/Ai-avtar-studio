'use client';

import { useState } from 'react';
import type { ContentPack } from '@/lib/content';
import { toDraftItems, formatTimedScript, type DraftItem } from '@/lib/content-drafts';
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

  /** Saves items as DRAFTS only. Nothing is submitted, approved or published here. */
  async function saveItems(items: DraftItem[], label: string) {
    setError(null);
    setSaved(null);
    try {
      const res = await fetch('/api/drafts/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not save drafts.');
        return;
      }
      setSaved(`${label}: saved ${data.saved} draft(s). Submit them for review in Drafts & Approval.`);
    } catch {
      setError('Network error. Nothing was saved. Check your connection and try again.');
    }
  }

  async function copyText(text: string) {
    setError(null);
    try {
      await navigator.clipboard.writeText(text);
      setSaved('Copied to clipboard.');
    } catch {
      setError('Copy is not available here. Long-press the text to select and copy it.');
    }
  }

  function itemsFor(kind: DraftItem['kind']): DraftItem[] {
    return pack ? toDraftItems(pack, platform).filter((i) => i.kind === kind) : [];
  }

  return (
    <div className="grid two">
      <div className="card stack">
        <h2>Brief</h2>
        <label htmlFor="topic">Topic</label>
        <input id="topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. budgeting for beginners" maxLength={120} />

        <label htmlFor="audience">Audience</label>
        <input id="audience" value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="e.g. first-time earners in Nepal" maxLength={120} />

        <label htmlFor="platform">Main platform</label>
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
            {busy ? 'Generating...' : 'Generate content'}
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
            <p className="muted">Mode: {pack.mode}</p>

            <button onClick={() => saveItems(toDraftItems(pack, platform), 'All content')}>
              Save All to Drafts ({toDraftItems(pack, platform).length} items)
            </button>

            {saved && <p className="badge ok">{saved}</p>}

            <h2 style={{ marginTop: 16 }}>Video hooks</h2>
            {pack.hooks.map((h, i) => (
              <div key={i} className="stack">
                <pre className="body">{h}</pre>
                <div className="row">
                  <button className="secondary" onClick={() => copyText(h)}>Copy</button>
                  <button className="secondary" onClick={() => saveItems(itemsFor('hook').slice(i, i + 1), `Hook ${i + 1}`)}>
                    Save hook
                  </button>
                </div>
              </div>
            ))}

            <h2 style={{ marginTop: 16 }}>Timed script (60 seconds)</h2>
            {pack.timedScript.map((s, i) => (
              <div key={i} className="scene">
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <b>{s.scene}</b>
                  <span className="badge accent">{s.time}</span>
                </div>
                <p className="muted">Voice-over: {s.voiceover}</p>
                <p className="muted">Visual: {s.visual}</p>
              </div>
            ))}
            <div className="row">
              <button className="secondary" onClick={() => copyText(formatTimedScript(pack))}>Copy script</button>
              <button className="secondary" onClick={() => saveItems(itemsFor('script'), 'Timed script')}>
                Save script
              </button>
            </div>

            <h2 style={{ marginTop: 16 }}>Platform captions</h2>
            {(
              [
                ['TikTok', pack.platformCaptions.tiktok, 'tiktok'],
                ['Facebook Reels', pack.platformCaptions.facebookReels, 'facebook'],
                ['YouTube Shorts', pack.platformCaptions.youtubeShorts, 'youtube'],
              ] as const
            ).map(([label, text]) => (
              <div key={label} className="stack">
                <b>{label}</b>
                <pre className="body">{text}</pre>
                <button className="secondary" onClick={() => copyText(text)}>Copy {label}</button>
              </div>
            ))}

            <h2 style={{ marginTop: 16 }}>SEO titles and description</h2>
            {pack.seo.titles.map((t, i) => (
              <pre key={i} className="body">{t}</pre>
            ))}
            <pre className="body">{pack.seo.description}</pre>
            <div className="row">
              <button className="secondary" onClick={() => copyText(`${pack.seo.titles[0]}\n\n${pack.seo.description}`)}>
                Copy title and description
              </button>
              <button className="secondary" onClick={() => saveItems(itemsFor('seo'), 'SEO')}>Save SEO</button>
            </div>

            <h2 style={{ marginTop: 16 }}>Hashtags</h2>
            <p className="muted">{pack.hashtags.join(' ')}</p>

            <h2 style={{ marginTop: 16 }}>Thumbnail concepts</h2>
            {pack.thumbnails.map((t, i) => (
              <div key={i} className="stack">
                <p className="muted">Concept: {t.concept}</p>
                <p className="muted">Overlay text: {t.overlayText}</p>
                <pre className="body">{t.imagePrompt}</pre>
                <div className="row">
                  <button className="secondary" onClick={() => copyText(t.imagePrompt)}>Copy image prompt</button>
                  <button className="secondary" onClick={() => saveItems(itemsFor('thumbnail').slice(i, i + 1), `Thumbnail ${i + 1}`)}>
                    Save concept
                  </button>
                </div>
              </div>
            ))}

            <h2 style={{ marginTop: 16 }}>Nepali voice-over</h2>
            <pre className="body">{pack.nepaliVoiceover}</pre>
            <div className="row">
              <button className="secondary" onClick={() => copyText(pack.nepaliVoiceover)}>Copy Nepali text</button>
              <button className="secondary" onClick={() => saveItems(itemsFor('voiceover'), 'Nepali voice-over')}>
                Save voice-over
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
