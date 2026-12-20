import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePack } from '../lib/ai/parse';

const good = {
  hooks: ['Hook one', 'Hook two'],
  scriptOutline: ['1. Hook', '2. Body'],
  captions: ['Caption'],
  hashtags: ['#learn'],
};

test('accepts valid JSON output', () => {
  const pack = parsePack(JSON.stringify(good));
  assert.equal(pack.mode, 'external');
  assert.deepEqual(pack.hooks, good.hooks);
});

test('accepts JSON wrapped in a markdown code fence', () => {
  const pack = parsePack('```json\n' + JSON.stringify(good) + '\n```');
  assert.equal(pack.captions[0], 'Caption');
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
