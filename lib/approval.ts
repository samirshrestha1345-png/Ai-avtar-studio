import type { Draft, DraftStatus } from './types';

/**
 * The human approval gate.
 *
 * Rules enforced here (server-side, so the browser cannot bypass them):
 *  - draft -> pending_review (submitted by creator)
 *  - pending_review -> approved | rejected (only a human, with a name)
 *  - approved -> published (only if PUBLISHING_ENABLED=true and a real
 *    platform connector exists; otherwise it is refused)
 *  - Text may be edited only while it has not been submitted (draft or rejected).
 *    Editing a pending or approved draft would let unreviewed text ride on an
 *    approval, so those are locked.
 *  - Deletion is allowed for draft and rejected items only, so no approval
 *    record is erased.
 */

const ALLOWED: Record<DraftStatus, DraftStatus[]> = {
  draft: ['pending_review'],
  pending_review: ['approved', 'rejected'],
  rejected: ['pending_review'],
  approved: ['published'],
  published: [],
};

export function canTransition(from: DraftStatus, to: DraftStatus): boolean {
  return ALLOWED[from].includes(to);
}

export function assertTransition(from: DraftStatus, to: DraftStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Illegal status change: ${from} -> ${to}`);
  }
}

export function canEdit(status: DraftStatus): boolean {
  return status === 'draft' || status === 'rejected';
}

export function canDelete(status: DraftStatus): boolean {
  return status === 'draft' || status === 'rejected';
}

/** Publishing requires: approved status, a named human approver, and the env switch. */
export function publishBlockReason(draft: Draft): string | null {
  if (draft.status !== 'approved') {
    return 'Draft is not approved. Human approval is required before publishing.';
  }
  if (!draft.approvedBy) {
    return 'No human approver recorded.';
  }
  if (process.env.PUBLISHING_ENABLED !== 'true') {
    return 'Publishing is switched off (PUBLISHING_ENABLED is not "true").';
  }
  return 'Upload is not built yet (planned for Phase 3). Connection tests only in Phase 2.';
}
