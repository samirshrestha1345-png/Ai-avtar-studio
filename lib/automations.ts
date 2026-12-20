import type { AutomationRule } from './types';

/**
 * Automation catalogue for Phase 1.
 * Every automation creates DRAFTS for human review. None publishes.
 * Enabling is a UI-only flag in Phase 1 (no background jobs run yet).
 */
export const AUTOMATIONS: AutomationRule[] = [
  {
    id: 'weekly-hook-batch',
    name: 'Weekly hook batch',
    description: 'Create 5 video hook drafts each week for review.',
    createsDraftsOnly: true,
    enabled: false,
  },
  {
    id: 'caption-refresh',
    name: 'Caption refresh',
    description: 'Create fresh caption drafts for approved video scripts.',
    createsDraftsOnly: true,
    enabled: false,
  },
  {
    id: 'thumbnail-brief',
    name: 'Thumbnail brief',
    description: 'Create a thumbnail concept draft for each new video plan.',
    createsDraftsOnly: true,
    enabled: false,
  },
];
