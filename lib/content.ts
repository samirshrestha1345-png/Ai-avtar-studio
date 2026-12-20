import type { Platform } from './types';

/**
 * Phase 1 content generator.
 *
 * This is deterministic, template-based output. It does NOT call any AI
 * API, so it never pretends external AI generation works. When an AI
 * provider is connected and tested in a later phase, replace the body of
 * generateContent() with a server-side call; the function signature and
 * the approval flow stay the same.
 */

export interface ContentRequest {
  topic: string;
  audience: string;
  platform: Platform;
  tone: 'educational' | 'bold' | 'friendly';
}

export interface ContentPack {
  hooks: string[];
  scriptOutline: string[];
  captions: string[];
  hashtags: string[];
  mode: 'template' | 'external';
  note: string;
}

const HOOK_FRAMES: Record<ContentRequest['tone'], string[]> = {
  educational: [
    'Most people get {topic} wrong. Here is the fix in 60 seconds.',
    'Three mistakes that stop {audience} from succeeding at {topic}.',
    'The simple {topic} method nobody explains clearly.',
  ],
  bold: [
    'Stop doing {topic} the old way. It is costing you.',
    'Unpopular opinion: {topic} is easier than you think.',
    'If you ignore {topic}, your competitors will not.',
  ],
  friendly: [
    'Hey {audience}, let us talk about {topic} today.',
    'Starting with {topic}? Save this before you begin.',
    'A small {topic} tip that made a big difference for me.',
  ],
};

function fill(template: string, req: ContentRequest): string {
  return template.replaceAll('{topic}', req.topic).replaceAll('{audience}', req.audience);
}

function slugTag(text: string): string {
  return '#' + text.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function generateContent(req: ContentRequest): ContentPack {
  const hooks = HOOK_FRAMES[req.tone].map((t) => fill(t, req));

  const scriptOutline = [
    `1. Hook (0-5s): ${hooks[0]}`,
    `2. Problem (5-15s): Explain why ${req.topic} matters to ${req.audience}.`,
    `3. Proof or example (15-40s): Show one real, verifiable example.`,
    `4. Steps (40-55s): Give 3 short, practical steps.`,
    `5. Call to action (55-60s): Ask viewers to comment or follow for the next part.`,
  ];

  const captions = [
    fill(`New on ${req.platform}: ${req.topic} explained simply for ${req.audience}. Save this post.`, req),
    fill(`Quick ${req.topic} lesson. Which step do you find hardest?`, req),
  ];

  const topicTag = slugTag(req.topic.split(' ').slice(0, 3).join(''));
  const hashtags = Array.from(
    new Set([topicTag, slugTag(req.audience.split(' ')[0] ?? 'creator'), '#contentcreator', '#learnonline']),
  );

  return {
    hooks,
    scriptOutline,
    captions,
    hashtags,
    mode: 'template',
    note:
      'Template output only. No external AI API is connected in Phase 1. Review and edit before submitting for approval.',
  };
}
