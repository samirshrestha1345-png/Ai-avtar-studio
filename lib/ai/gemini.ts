import 'server-only';
import type { ContentPack, ContentRequest } from '@/lib/content';
import { buildContentPrompt } from './prompt';
import { parsePack } from './parse';

/**
 * Google Gemini provider (SERVER-ONLY).
 *
 * Reads GEMINI_API_KEY and GEMINI_MODEL from the server environment only.
 * The key is sent in the x-goog-api-key header to Google's API and is never
 * returned to the browser or written to logs. Upstream response bodies are
 * never echoed back, because they can contain account details.
 */

const DEFAULT_MODEL = 'gemini-2.5-flash';
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const MODEL_PATTERN = /^[a-zA-Z0-9.\-]{1,80}$/;

export function geminiConfig(): { apiKey: string; model: string } | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const configured = process.env.GEMINI_MODEL?.trim();
  const model = configured && MODEL_PATTERN.test(configured) ? configured : DEFAULT_MODEL;
  return { apiKey, model };
}

function friendlyError(status: number): string {
  if (status === 400) return 'Gemini rejected the request. Check GEMINI_MODEL on the server.';
  if (status === 401 || status === 403) return 'Gemini rejected the API key. Check GEMINI_API_KEY on the server.';
  if (status === 404) return 'Gemini model not found. Check GEMINI_MODEL on the server.';
  if (status === 429) return 'Gemini rate or quota limit reached. Try again later.';
  return `Gemini returned HTTP ${status}.`;
}

export async function generateWithGemini(req: ContentRequest): Promise<ContentPack> {
  const cfg = geminiConfig();
  if (!cfg) throw new Error('Gemini is not configured on the server.');

  let res: Response;
  try {
    res = await fetch(`${ENDPOINT}/${cfg.model}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cfg.apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: buildContentPrompt(req) }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
        },
      }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    // Never echo the underlying error: it can contain request details.
    throw new Error('Could not reach Google Gemini. Check the server internet access and try again.');
  }

  if (!res.ok) throw new Error(friendlyError(res.status));

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
    promptFeedback?: { blockReason?: string };
  };

  if (json.promptFeedback?.blockReason) {
    throw new Error('Gemini blocked this request. Try a different topic wording.');
  }
  const candidate = json.candidates?.[0];
  const text = (candidate?.content?.parts ?? []).map((p) => p.text ?? '').join('');
  if (!text.trim()) throw new Error('Gemini returned an empty answer. Try again.');

  return parsePack(text, 'gemini');
}
