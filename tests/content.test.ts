import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateContent } from '../lib/content';
import { parsePack } from '../lib/ai/parse';
import { toDraftItems } from '../lib/content-drafts';
import { buildContentPrompt } from '../lib/ai/prompt';

const req = { topic: 'budgeting for beginners', audience: 'first-time earners in Nepal', platform: 'youtube' as const, tone: 'educational' as const };

test('template output passes the same strict validator as external AI output', () => {
  const pack = generateContent(req);
  const { mode: _m, note: _n, ...fields } = pack;
  const reparsed = parsePack(JSON.stringify(fields));
  assert.equal(reparsed.timedScript.length, 5);
  assert.equal(reparsed.thumbnails.length, 2);
});

test('timed script covers 0:00 to 1:00 in order', () => {
  const pack = generateContent(req);
  assert.equal(pack.timedScript[0].time.split('-')[0], '0:00');
  assert.equal(pack.timedScript[pack.timedScript.length - 1].time.split('-')[1], '1:00');
});

test('thumbnail overlay text is at most 4 words', () => {
  for (const t of generateContent(req).thumbnails) {
    assert.ok(t.overlayText.split(' ').length <= 4);
  }
});

test('Nepali voice-over is Devanagari text', () => {
  assert.match(generateContent(req).nepaliVoiceover, /[\u0900-\u097F]/);
});

test('template mode is labelled as template output', () => {
  const pack = generateContent(req);
  assert.equal(pack.mode, 'template');
  assert.match(pack.note, /Template output only/);
});

test('Save All produces one draft item per content piece with the right kinds', () => {
  const items = toDraftItems(generateContent(req), 'youtube');
  const kinds = new Set(items.map((i) => i.kind));
  for (const k of ['hook', 'script', 'caption', 'seo', 'thumbnail', 'voiceover']) {
    assert.ok(kinds.has(k as never), `missing kind ${k}`);
  }
  assert.ok(items.length >= 12);
  assert.ok(items.every((i) => i.body.trim().length > 0));
});

test('platform captions are attached to the matching platform', () => {
  const items = toDraftItems(generateContent(req), 'youtube');
  assert.equal(items.find((i) => i.title === 'TikTok caption')?.platform, 'tiktok');
  assert.equal(items.find((i) => i.title === 'Facebook Reels caption')?.platform, 'facebook');
  assert.equal(items.find((i) => i.title === 'YouTube Shorts caption')?.platform, 'youtube');
});

test('the prompt asks for JSON only and names every required key', () => {
  const prompt = buildContentPrompt(req);
  assert.match(prompt, /ONLY one JSON object/);
  for (const key of ['timedScript', 'platformCaptions', 'seo', 'thumbnails', 'nepaliVoiceover']) {
    assert.ok(prompt.includes(key), `prompt missing ${key}`);
  }
});
