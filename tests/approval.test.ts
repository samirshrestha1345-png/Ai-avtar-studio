import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canDelete, canEdit, canTransition, publishBlockReason } from '../lib/approval';
import type { Draft } from '../lib/types';

const base: Draft = {
  id: 'x', title: 't', kind: 'hook', body: 'b', platform: 'youtube', hashtags: [],
  status: 'approved', createdAt: '', updatedAt: '', approvedBy: 'Samir', approvedAt: '', history: [],
};

test('draft cannot jump straight to approved', () => {
  assert.equal(canTransition('draft', 'approved'), false);
});

test('draft -> pending_review -> approved is the only approval path', () => {
  assert.equal(canTransition('draft', 'pending_review'), true);
  assert.equal(canTransition('pending_review', 'approved'), true);
});

test('published is terminal', () => {
  assert.equal(canTransition('published', 'draft'), false);
  assert.equal(canTransition('published', 'approved'), false);
});

test('only draft and rejected items can be edited', () => {
  assert.equal(canEdit('draft'), true);
  assert.equal(canEdit('rejected'), true);
  assert.equal(canEdit('pending_review'), false);
  assert.equal(canEdit('approved'), false);
  assert.equal(canEdit('published'), false);
});

test('only draft and rejected items can be deleted (review record is kept otherwise)', () => {
  assert.equal(canDelete('draft'), true);
  assert.equal(canDelete('pending_review'), false);
  assert.equal(canDelete('approved'), false);
});

test('publish is refused when not approved', () => {
  const reason = publishBlockReason({ ...base, status: 'pending_review' });
  assert.match(reason ?? '', /not approved/);
});

test('publish is refused without a named approver', () => {
  const reason = publishBlockReason({ ...base, approvedBy: null });
  assert.match(reason ?? '', /No human approver/);
});

test('publish is refused while PUBLISHING_ENABLED is off', () => {
  delete process.env.PUBLISHING_ENABLED;
  const reason = publishBlockReason(base);
  assert.match(reason ?? '', /switched off/);
});

test('publish is still refused in Phase 2 even when switched on (no upload yet)', () => {
  process.env.PUBLISHING_ENABLED = 'true';
  const reason = publishBlockReason(base);
  assert.match(reason ?? '', /Upload is not built yet/);
  delete process.env.PUBLISHING_ENABLED;
});
