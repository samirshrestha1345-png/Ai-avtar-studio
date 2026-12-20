'use client';

import { useState } from 'react';

/**
 * Phase 1 thumbnail module: builds a text brief (layout, text, colours, mood)
 * and saves it as a thumbnail DRAFT. No image is generated yet.
 */
export function ThumbnailBrief() {
  const [title, setTitle] = useState('');
  const [overlay, setOverlay] = useState('');
  const [mood, setMood] = useState('bold and clean');
  const [status, setStatus] = useState<string | null>(null);

  async function save() {
    setStatus(null);
    const body = [
      `Video title: ${title}`,
      `Overlay text (max 4 words): ${overlay}`,
      `Mood: ${mood}`,
      'Layout: subject on the right third, overlay text on the left, high contrast.',
      'Colours: 2 main colours plus white text. Check readability on a phone screen.',
      'Check before use: no copyrighted logos or characters; no misleading claims.',
    ].join('\n');

    const res = await fetch('/api/drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: `Thumbnail: ${title}`, kind: 'thumbnail', body, platform: 'youtube', hashtags: [] }),
    });
    const data = await res.json();
    setStatus(res.ok ? 'Thumbnail brief saved as a draft.' : data.error ?? 'Could not save.');
  }

  return (
    <div className="card stack">
      <label htmlFor="ttitle">Video title</label>
      <input id="ttitle" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} />

      <label htmlFor="overlay">Overlay text (max 4 words)</label>
      <input id="overlay" value={overlay} onChange={(e) => setOverlay(e.target.value)} maxLength={40} />

      <label htmlFor="mood">Mood</label>
      <select id="mood" value={mood} onChange={(e) => setMood(e.target.value)}>
        <option>bold and clean</option>
        <option>calm and educational</option>
        <option>energetic and fun</option>
      </select>

      <div className="row">
        <button onClick={save} disabled={!title.trim()}>Save thumbnail brief as draft</button>
      </div>
      {status && <p className="muted">{status}</p>}
    </div>
  );
}
