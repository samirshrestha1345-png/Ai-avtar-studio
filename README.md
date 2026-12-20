# AI Creator Studio (AI Avatar Studio) - Phase 1

A mobile-friendly content studio built with **Next.js 15**, **React 19** and **TypeScript**.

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
- `next` 15.5.x is the patched Next.js 15 line. Its remaining advisories are fixed only in Next 16, a major upgrade planned for a later phase.
