// Shared domain types for the AI Creator Studio (Phase 2).

export type Platform = 'youtube' | 'tiktok' | 'instagram' | 'facebook';

export const PLATFORMS: Platform[] = ['youtube', 'tiktok', 'instagram', 'facebook'];

/**
 * Draft lifecycle. A draft can only reach "published" through the
 * approval gate in lib/approval.ts. Nothing skips "approved".
 */
export type DraftStatus =
  | 'draft'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'published';

export const DRAFT_KINDS = [
  'hook',
  'script',
  'caption',
  'thumbnail',
  'video_plan',
  'seo',
  'voiceover',
] as const;

export type DraftKind = (typeof DRAFT_KINDS)[number];

export interface Draft {
  id: string;
  title: string;
  kind: DraftKind;
  body: string;
  platform: Platform | null;
  hashtags: string[];
  status: DraftStatus;
  createdAt: string;
  updatedAt: string;
  /** Set only when a human explicitly approves. */
  approvedBy: string | null;
  approvedAt: string | null;
  /** Human-readable history for audit (who did what, when). */
  history: DraftEvent[];
}

export interface DraftEvent {
  at: string;
  action:
    | 'created'
    | 'edited'
    | 'submitted'
    | 'approved'
    | 'rejected'
    | 'published_attempt'
    | 'published';
  note?: string;
}

export interface ChannelStatus {
  platform: Platform;
  label: string;
  /** Server env variables are set. */
  configured: boolean;
  /** An account is authorised and a token is stored on the server. */
  linked: boolean;
  /** configured AND linked. */
  connected: boolean;
  /** Which server env variables must exist before connecting. */
  requiredEnv: string[];
}

export interface AutomationRule {
  id: string;
  name: string;
  description: string;
  /** Automations never publish directly; they only create drafts for review. */
  createsDraftsOnly: true;
  enabled: boolean;
}
