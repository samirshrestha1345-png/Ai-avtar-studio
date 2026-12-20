import type { ContentPack } from './content';
import type { DraftKind, Platform } from './types';

/**
 * Turns a generated ContentPack into draft items for "Save All to Drafts".
 * Pure function: no network, no file access, so it is unit-tested.
 */

export interface DraftItem {
  title: string;
  kind: DraftKind;
  body: string;
  platform: Platform | null;
  hashtags: string[];
}

export function formatTimedScript(pack: ContentPack): string {
  return pack.timedScript
    .map((s) => `[${s.time}] ${s.scene}\nVoice-over: ${s.voiceover}\nVisual: ${s.visual}`)
    .join('\n\n');
}

export function toDraftItems(pack: ContentPack, platform: Platform): DraftItem[] {
  const tags = pack.hashtags;
  const items: DraftItem[] = [];

  pack.hooks.forEach((h, i) =>
    items.push({ title: `Hook ${i + 1}`, kind: 'hook', body: h, platform, hashtags: tags }),
  );

  items.push({
    title: 'Timed script',
    kind: 'script',
    body: formatTimedScript(pack),
    platform,
    hashtags: tags,
  });

  pack.captions.forEach((c, i) =>
    items.push({ title: `Caption ${i + 1}`, kind: 'caption', body: c, platform, hashtags: tags }),
  );

  items.push(
    { title: 'TikTok caption', kind: 'caption', body: pack.platformCaptions.tiktok, platform: 'tiktok', hashtags: tags },
    {
      title: 'Facebook Reels caption',
      kind: 'caption',
      body: pack.platformCaptions.facebookReels,
      platform: 'facebook',
      hashtags: tags,
    },
    {
      title: 'YouTube Shorts caption',
      kind: 'caption',
      body: pack.platformCaptions.youtubeShorts,
      platform: 'youtube',
      hashtags: tags,
    },
  );

  items.push({
    title: 'SEO titles and description',
    kind: 'seo',
    body: [...pack.seo.titles.map((t, i) => `Title ${i + 1}: ${t}`), '', pack.seo.description].join('\n'),
    platform,
    hashtags: tags,
  });

  pack.thumbnails.forEach((t, i) =>
    items.push({
      title: `Thumbnail concept ${i + 1}`,
      kind: 'thumbnail',
      body: `Concept: ${t.concept}\nOverlay text: ${t.overlayText}\nAI image prompt: ${t.imagePrompt}`,
      platform: 'youtube',
      hashtags: [],
    }),
  );

  items.push({
    title: 'Nepali voice-over',
    kind: 'voiceover',
    body: pack.nepaliVoiceover,
    platform,
    hashtags: [],
  });

  return items;
}
