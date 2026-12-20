import 'server-only';
import { generateContent, type ContentPack, type ContentRequest } from '@/lib/content';
import { parsePack } from './parse';
import { buildContentPrompt } from './prompt';
import { generateWithGemini, geminiConfig } from './gemini';

/**
 * AI provider selection (SERVER-ONLY).
 *
 * Priority:
 *  1. gemini   : GEMINI_API_KEY is set (optional GEMINI_MODEL).
 *  2. external : AI_PROVIDER_BASE_URL, AI_PROVIDER_MODEL and AI_PROVIDER_API_KEY
 *                are all set (any OpenAI-compatible chat endpoint).
 *  3. template : built-in, no network. Always available.
 *
 * API keys are read only here and in lib/ai/gemini.ts, on the server. They are
 * never logged and never returned to the browser.
 */

export interface AiProvider {
  readonly mode: 'template' | 'external' | 'gemini';
  generate(req: ContentRequest): Promise<ContentPack>;
}

export type ProviderMode = AiProvider['mode'];

const templateProvider: AiProvider = {
  mode: 'template',
  async generate(req) {
    return generateContent(req);
  },
};

function externalConfigured(): boolean {
  return Boolean(
    process.env.AI_PROVIDER_BASE_URL && process.env.AI_PROVIDER_MODEL && process.env.AI_PROVIDER_API_KEY,
  );
}

export function getAiProviderStatus(): { mode: ProviderMode; configured: boolean } {
  if (geminiConfig()) return { mode: 'gemini', configured: true };
  if (externalConfigured()) return { mode: 'external', configured: true };
  return { mode: 'template', configured: false };
}

export function getAiProvider(): AiProvider {
  const status = getAiProviderStatus();
  if (status.mode === 'gemini') {
    return { mode: 'gemini', generate: generateWithGemini };
  }
  if (status.mode === 'external') {
    return externalProvider();
  }
  return templateProvider;
}

function externalProvider(): AiProvider {
  return {
    mode: 'external',
    async generate(req) {
      const base = process.env.AI_PROVIDER_BASE_URL!.replace(/\/+$/, '');
      const model = process.env.AI_PROVIDER_MODEL!;
      const key = process.env.AI_PROVIDER_API_KEY!;

      let res: Response;
      try {
        res = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: buildContentPrompt(req) }],
            temperature: 0.7,
          }),
          signal: AbortSignal.timeout(90_000),
        });
      } catch {
        throw new Error('Could not reach the AI provider. Check AI_PROVIDER_BASE_URL and try again.');
      }

      if (!res.ok) {
        // Do not echo the upstream body: it may contain account details.
        throw new Error(`AI provider returned HTTP ${res.status}.`);
      }

      const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = json.choices?.[0]?.message?.content ?? '';
      return parsePack(text, 'external');
    },
  };
}
