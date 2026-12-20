import 'server-only';
import { generateContent, type ContentPack, type ContentRequest } from '@/lib/content';
import { parsePack } from './parse';

/**
 * AI provider abstraction (SERVER-ONLY).
 *
 * Two implementations:
 *  - template : built-in, no network. Always available.
 *  - external : OpenAI-compatible chat endpoint. Used ONLY when all of
 *               AI_PROVIDER_BASE_URL, AI_PROVIDER_MODEL and AI_PROVIDER_API_KEY
 *               are set. It is untested against a live key until the owner
 *               runs the connection test.
 *
 * The API key is read here, sent only in the Authorization header to the
 * configured base URL, and never logged or returned to the browser.
 */

export interface AiProvider {
  readonly mode: 'template' | 'external';
  generate(req: ContentRequest): Promise<ContentPack>;
}

const templateProvider: AiProvider = {
  mode: 'template',
  async generate(req) {
    return generateContent(req);
  },
};

export function getAiProviderStatus(): { mode: 'template' | 'external'; configured: boolean } {
  const configured = Boolean(
    process.env.AI_PROVIDER_BASE_URL && process.env.AI_PROVIDER_MODEL && process.env.AI_PROVIDER_API_KEY,
  );
  return { mode: configured ? 'external' : 'template', configured };
}

export function getAiProvider(): AiProvider {
  const status = getAiProviderStatus();
  if (!status.configured) return templateProvider;
  return externalProvider();
}

function externalProvider(): AiProvider {
  return {
    mode: 'external',
    async generate(req) {
      const base = process.env.AI_PROVIDER_BASE_URL!.replace(/\/+$/, '');
      const model = process.env.AI_PROVIDER_MODEL!;
      const key = process.env.AI_PROVIDER_API_KEY!;

      const prompt = [
        `Create short-form video content for ${req.platform}.`,
        `Topic: ${req.topic}. Audience: ${req.audience}. Tone: ${req.tone}.`,
        'Return ONLY JSON with keys: hooks (array of 3 strings), scriptOutline (array of 5 strings), captions (array of 2 strings), hashtags (array of strings).',
        'Do not make false claims. Do not invent statistics.',
      ].join('\n');7

      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.7,
        }),
        signal: AbortSignal.timeout(90_000),
      });

      if (!res.ok) {
        // Do not echo the upstream body: it may contain account details.
        throw new Error(`AI provider returned HTTP ${res.status}.`);
      }

      const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = json.choices?.[0]?.message?.content ?? '';
      return parsePack(text);
    },
  };
}
