# AI Creator Studio (AI Avatar Studio) - Phase 2

A mobile-friendly content studio built with **Next.js 16**, **React 19** and **TypeScript**.

**Core rule: nothing is published without explicit human approval.**

## What Phase 1 includes

| Module | Status in Phase 1 |
|---|---|
| Responsive dashboard | Built |
| AI Content Studio (hooks, scripts, captions, hashtags) | Built, template-based (no AI API yet) |
| Video Editor | Planned (FFmpeg job shape defined, not executed) |
| Thumbnail briefs | Built, saved as drafts (no image generation yet) |
| Draft management and approval queue | Built, with audit history |
| Automation dashboard | Built, all automations are off and create drafts only |
| Social channels (YouTube, TikTok, Instagram, Facebook) | Connection status only |
| Publishing | Gate built; always refused until a real connector is tested |

## Draft lifecycle

```
draft --submit--> pending_review --approve (with reviewer name)--> approved --publish gate--> published
                        |
                        +--reject (with reason)--> rejected --resubmit--> pending_review
```

The publish gate refuses unless **all** of these are true:

1. The draft is `approved`.
2. A named human approved it.
3. `PUBLISHING_ENABLED=true` is set on the server.
4. A tested platform connector exists.

Every refused attempt is written to the draft's audit history.

## Security design

- API keys are read **only on the server** (`process.env`, inside `app/api/*` and `lib/*`).
- No secret is prefixed with `NEXT_PUBLIC_`, so no secret reaches the browser.
- The channels API returns only connected / not connected. It never returns values.
- All API inputs are validated (`lib/validate.ts`).
- Basic security headers are set in `next.config.mjs`.
- `.env*.local` and `data/` are git-ignored.

## Getting started (Android-friendly steps)

1. Install Node.js 20 or newer (LTS) on your computer.
2. Clone the repository and open a terminal in the project folder.
3. Run `npm install`.
4. Copy `.env.example` to `.env.local`. Leave the values empty for now.
5. Run `npm run dev` and open `http://localhost:3000`.
6. Check the build with `npm run build`, and check types with `npm run typecheck`.

## Project structure

```
app/                 pages (App Router) and API routes
  api/               server-only endpoints (content, drafts, publish gate, channels)
components/          client components (sidebar, content studio, draft queue, thumbnail brief)
lib/                 server logic: approval rules, draft store, channels, content templates, FFmpeg plan
data/                local draft store (created at runtime, git-ignored)
```

## Roadmap (not in Phase 1)

- Connect and test one AI provider on the server.
- Connect and test the YouTube API, then the others one by one.
- Run FFmpeg in a sandboxed worker for the video editor.
- Replace the JSON draft store with a real database.
- Add authentication before any public deployment.

## Known limits

- The draft store is a local JSON file. It suits single-user development, not multi-user hosting.
- There is no login yet. Add authentication before deploying publicly.
- Runs on Next.js 16.5 (no known audit issues at the time of upgrade). Node.js 20.9 or newer is required.

## Phase 2: complete content generation

Phase 2 adds full content packs and safe draft handling. Phase 1 features still work.

### What Phase 2 adds

- **Timed script**: a 60-second scene-by-scene script with timestamps, voice-over and visual notes.
- **Platform captions**: separate captions for TikTok, Facebook Reels and YouTube Shorts.
- **SEO**: three title options and a description, with hashtags.
- **Thumbnail concepts**: concept, overlay text (max 4 words) and an English AI image prompt.
- **Nepali voice-over**: a Devanagari script ready for a text-to-speech tool. Have a native speaker check it.
- **Save All to Drafts**: saves every generated item in one atomic step. Nothing is submitted or published.
- **Edit, delete and reuse drafts**: edit draft or rejected items, delete items that were never approved, or copy any draft as a new draft.
- **Google Gemini**: the server calls the Gemini API when `GEMINI_API_KEY` is set. The key never reaches the browser.
- **Android-friendly layout**: one column on phones, full-width touch buttons and 48px minimum button height.

### Generation order

1. `GEMINI_API_KEY` set: Google Gemini.
2. The three `AI_PROVIDER_*` variables set: any OpenAI-compatible endpoint.
3. Nothing set: built-in templates (no network).

Model output is validated strictly. Anything malformed is rejected and never shown.

### Safety rules kept in Phase 2

- Text can be edited only while a draft is `draft` or `rejected`. Pending or approved text cannot change, so unreviewed text never rides on an approval.
- Drafts that were submitted, approved or published cannot be deleted, so the review record is kept.
- Writes to the draft store run through one queue, so simultaneous saves cannot overwrite each other.
- Publishing is still refused. Upload is planned for Phase 3.

### Gemini setup (beginner steps, Android-friendly)

1. Open Google AI Studio in your phone browser and create an API key.
2. On Render, open the service, go to **Environment**, add `GEMINI_API_KEY`, and save.
3. Optional: add `GEMINI_MODEL` if your account uses a different model name.
4. Redeploy. Open **AI Content**, enter a topic and audience, and tap **Generate content**.

On your own computer, put the same values in `.env.local`, never in Git.

### Known limits (Phase 2)

- The draft store is still a local JSON file. On Render's free plan the disk is not permanent. Drafts can be lost when the service restarts or redeploys. Use a database before relying on drafts.
- The Nepali voice-over from the template is basic. Gemini output is better, but still needs a native-speaker check.
- No avatar or video rendering is built yet.

## Phase 2 (earlier step): connectors

- **AI provider layer** (`lib/ai/`): template mode by default. External mode only when `AI_PROVIDER_BASE_URL`, `AI_PROVIDER_MODEL` and `AI_PROVIDER_API_KEY` are all set. Model output is validated strictly.
- **YouTube connector** (`lib/connectors/`): Google OAuth with read-only scope, state cookie for CSRF protection, tokens stored server-side (`data/connectors.json`, mode 0600), automatic token refresh, and a live connection test.
- **Still not built**: uploading to any platform. Publishing is refused until Phase 3.

### YouTube setup (beginner steps)

1. Go to Google Cloud Console, create a project, and enable **YouTube Data API v3**.
2. Create OAuth credentials of type **Web application**.
3. Add `http://localhost:3000/api/auth/youtube/callback` as an authorised redirect URI.
4. Put the client ID and secret in `.env.local` (never commit that file).
5. Restart `npm run dev`, open **Channels**, tap **Connect YouTube**, then **Test connection**.

### Tests

`npm test` runs unit tests for the approval rules and AI output validation. `npm run check` runs typecheck and tests.
