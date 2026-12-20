import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePack } from '../lib/ai/parse';

const good = {
  hooks: ['Hook one', 'Hook two'],
  scriptOutline: ['1. Hook', '2. Body'],
  captions: ['Caption'],
  hashtags: ['#learn'],
  timedScript: [
    { time: '0:00-0:05', scene: 'Hook', voiceover: 'Hello', visual: 'Presenter' },
    { time: '0:05-0:30', scene: 'Body', voiceover: 'Main point', visual: 'Screen' },
    { time: '0:30-1:00', scene: 'CTA', voiceover: 'Follow us', visual: 'End card' },
  ],
  platformCaptions: { tiktok: 'TT caption', facebookReels: 'FB caption', youtubeShorts: 'YT caption' },
  seo: { titles: ['A title'], description: 'A description' },
  thumbnails: [{ concept: 'Face close-up', overlayText: 'Save money', imagePrompt: 'Photo of a person' }],
  nepaliVoiceover: 'नमस्ते, यो एउटा परीक्षण हो।',
};

test('accepts valid JSON output', () => {
  const pack = parsePack(JSON.stringify(good));
  assert.equal(pack.mode, 'external');
  assert.deepEqual(pack.hooks, good.hooks);
  assert.equal(pack.timedScript.length, 3);
});

test('marks Gemini output with the gemini mode', () => {
  const pack = parsePack(JSON.stringify(good), 'gemini');
  assert.equal(pack.mode, 'gemini');
  assert.match(pack.note, /Gemini/);
});

test('accepts JSON wrapped in a markdown code fence', () => {
  const pack = parsePack('```json\n' + JSON.stringify(good) + '\n```');
  assert.equal(pack.captions[0], 'Caption');
});

test('accepts JSON with leading commentary', () => {
  const pack = parsePack('Here you go:\n' + JSON.stringify(good));
  assert.equal(pack.seo.description, 'A description');
});

test('rejects non-JSON output', () => {
  assert.throws(() => parsePack('here are your hooks: ...'), /not valid JSON/);
});

test('rejects wrong shape', () => {
  assert.throws(() => parsePack(JSON.stringify({ hooks: 'nope' })), /expected shape/);
});

test('rejects empty strings inside arrays', () => {
  assert.throws(() => parsePack(JSON.stringify({ ...good, hooks: ['   '] })), /expected shape/);
});

test('rejects a missing Phase 2 field and names it', () => {
  const { nepaliVoiceover: _omit, ...rest } = good;
  assert.throws(() => parsePack(JSON.stringify(rest)), /field: nepaliVoiceover/);
});

test('rejects too many thumbnail concepts', () => {
  const many = Array.from({ length: 5 }, () => good.thumbnails[0]);
  assert.throws(() => parsePack(JSON.stringify({ ...good, thumbnails: many })), /field: thumbnails/);
});
