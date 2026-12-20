import type { Platform } from './types';

/**
 * Content generator (Phase 2).
 *
 * generateContent() is the built-in TEMPLATE generator. It makes no network
 * call and is always available, so the app works with no API key at all.
 * When GEMINI_API_KEY (or the generic AI_PROVIDER_* set) is configured on the
 * server, lib/ai/provider.ts uses the external model instead and validates
 * its output against the same ContentPack shape.
 */

export interface ContentRequest {
  topic: string;
  audience: string;
  platform: Platform;
  tone: 'educational' | 'bold' | 'friendly';
}

export interface TimedScene {
  /** Timestamp range, e.g. "0:00-0:05". */
  time: string;
  scene: string;
  voiceover: string;
  visual: string;
}

export interface PlatformCaptions {
  tiktok: string;
  facebookReels: string;
  youtubeShorts: string;
}

export interface SeoPack {
  titles: string[];
  description: string;
}

export interface ThumbnailConcept {
  concept: string;
  /** Maximum 4 words. */
  overlayText: string;
  /** English prompt for an AI image tool. No real logos or brand names. */
  imagePrompt: string;
}

export interface ContentPack {
  hooks: string[];
  scriptOutline: string[];
  captions: string[];
  hashtags: string[];
  timedScript: TimedScene[];
  platformCaptions: PlatformCaptions;
  seo: SeoPack;
  thumbnails: ThumbnailConcept[];
  /** Nepali (Devanagari) voice-over script, ready for a text-to-speech tool. */
  nepaliVoiceover: string;
  mode: 'template' | 'external' | 'gemini';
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

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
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
  const tagLine = hashtags.join(' ');

  const timedScript: TimedScene[] = [
    {
      time: '0:00-0:05',
      scene: 'Hook',
      voiceover: hooks[0],
      visual: 'Close-up of the presenter, bold caption on screen.',
    },
    {
      time: '0:05-0:15',
      scene: 'Problem',
      voiceover: `Many ${req.audience} struggle with ${req.topic}. Here is why it matters.`,
      visual: 'Simple graphic showing the problem, then the presenter.',
    },
    {
      time: '0:15-0:40',
      scene: 'Example',
      voiceover: `Let us look at one real example of ${req.topic}.`,
      visual: 'Screen recording or b-roll that shows the example.',
    },
    {
      time: '0:40-0:55',
      scene: 'Steps',
      voiceover: 'Step one, step two, step three. Keep each one short.',
      visual: 'Numbered text cards appear one at a time.',
    },
    {
      time: '0:55-1:00',
      scene: 'Call to action',
      voiceover: 'Comment which step you find hardest, and follow for part two.',
      visual: 'Presenter points at the follow button; end card.',
    },
  ];

  const platformCaptions: PlatformCaptions = {
    tiktok: `${captions[0]} ${tagLine}`.slice(0, 2200),
    facebookReels: `${captions[1]} ${tagLine}`.slice(0, 2200),
    youtubeShorts: `${req.topic} in 60 seconds. ${hooks[0]} ${tagLine}`.slice(0, 2200),
  };

  const seo: SeoPack = {
    titles: [
      capitalise(`${req.topic} explained simply for ${req.audience}`).slice(0, 100),
      capitalise(`${req.topic}: 3 steps for beginners`).slice(0, 100),
      capitalise(`The ${req.topic} mistake most people make`).slice(0, 100),
    ],
    description: [
      `${capitalise(req.topic)}, explained simply for ${req.audience}.`,
      'In this short video you will see the key idea, one example and three practical steps.',
      `Hashtags: ${hashtags.join(' ')}`,
      'Check every fact before you publish. Add your own source for any number you mention.',
    ].join('\n\n'),
  };

  const overlay = req.topic.split(' ').slice(0, 4).join(' ');
  const thumbnails: ThumbnailConcept[] = [
    {
      concept: `Presenter with a surprised expression, one hand pointing at the title text, ${req.topic} on a simple background.`,
      overlayText: overlay,
      imagePrompt: `Photorealistic 16:9 YouTube thumbnail, a friendly presenter for ${req.audience} with a surprised expression, pointing at empty space on the left, clean bright background, high contrast, shallow depth of field, no logos, no brand names, no text inside the image.`,
    },
    {
      concept: `Split screen: a messy "before" side and a clean "after" side for ${req.topic}.`,
      overlayText: 'Before vs after',
      imagePrompt: `Vertical 9:16 split-screen thumbnail, left side cluttered and dim, right side bright and organised, symbolising ${req.topic}, bold colour blocks, sharp focus, no logos, no text inside the image.`,
    },
  ];

  const nepaliVoiceover = [
    `नमस्ते! आज हामी "${req.topic}" बारे सरल भाषामा कुरा गर्दैछौं।`,
    `यो ${req.audience} का लागि विशेष उपयोगी हुन सक्छ।`,
    'पहिलो चरण: सुरुमै मुख्य कुरा बुझ्नुहोस्।',
    'दोस्रो चरण: एउटा साधारण उदाहरण हेर्नुहोस्।',
    'तेस्रो चरण: छोटो अभ्यास गर्नुहोस्।',
    'यदि यो उपयोगी लाग्यो भने, कमेन्टमा बताउनुहोस् र फलो गर्नुहोस्।',
  ].join(' ');

  return {
    hooks,
    scriptOutline,
    captions,
    hashtags,
    timedScript,
    platformCaptions,
    seo,
    thumbnails,
    nepaliVoiceover,
    mode: 'template',
    note:
      'Template output only. No AI model is connected. Review every line, check facts, and have a native speaker review the Nepali voice-over before submitting for approval.',
  };
}
