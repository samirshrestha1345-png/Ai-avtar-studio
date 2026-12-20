import type { ContentRequest } from '@/lib/content';

/**
 * Builds the instruction sent to an external model. Pure (no secrets, no
 * network), so it can be unit-tested. The model must reply with ONLY JSON
 * matching the shape described here; lib/ai/parse.ts enforces it.
 */
export function buildContentPrompt(req: ContentRequest): string {
  return [
    'You are a professional short-form video content producer.',
    `Platform focus: ${req.platform}. Topic: ${req.topic}. Audience: ${req.audience}. Tone: ${req.tone}.`,
    '',
    'Return ONLY one JSON object (no markdown, no commentary) with exactly these keys:',
    '- hooks: array of 3 short opening lines (English).',
    '- scriptOutline: array of 5 strings, one per beat of a 60-second video (English).',
    '- captions: array of 2 short captions (English).',
    '- hashtags: array of 5 to 10 hashtags, each starting with #.',
    '- timedScript: array of 5 objects, each with time ("0:00-0:05" style, covering 0:00 to 1:00), scene, voiceover (English), visual.',
    '- platformCaptions: object with tiktok, facebookReels, youtubeShorts (each a caption suited to that platform).',
    '- seo: object with titles (array of 3 titles, max 100 characters each) and description (max 1500 characters).',
    '- thumbnails: array of 2 objects with concept, overlayText (max 4 words) and imagePrompt (English, no logos or brand names, no text inside the image).',
    '- nepaliVoiceover: a natural spoken Nepali voice-over script in Devanagari script covering the same message as timedScript (max 1500 characters).',
    '',
    'Rules: do not make false claims, do not invent statistics, sources or prices. Use simple, clear language.',
  ].join('\n');
}
