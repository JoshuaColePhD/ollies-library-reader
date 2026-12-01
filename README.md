# Ollie’s Library

Illustrated, guided readings of classic stories. The library holds one lesson, *Beneath the Carnival*, an adaptation of Edgar Allan Poe’s “The Cask of Amontillado” in five chapters. Readers can listen with word-by-word follow-along, collect evidence from Poe’s text, make and revisit predictions, practice, and talk a scene through with Ollie the otter.

Progress is saved in the browser. There are no accounts.

## Local development

Requires Node 22 or later.

```sh
npm install
npm run dev
```

Open http://localhost:3000. The app works with no configuration.

## Environment

Copy `.env.example` to `.env.local` and fill in what you need. All variables are server-only.

| Feature | Variables |
| --- | --- |
| Live text chat | `OPENAI_API_KEY`, `AI_LIVE_ENABLED=true`, optional `AI_MODEL` |
| Live voice | `OPENAI_API_KEY`, `VOICE_LIVE_ENABLED=true`, `VOICE_SESSION_SECRET`, optional `VOICE_*` settings |
| Shared rate limits | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `TUTOR_RATE_LIMIT_SECRET` |

Without keys, Ollie replies with written guidance and voice is hidden. In production, live features need the shared rate limits and otherwise fall back; `next dev` on localhost uses in-memory limits.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm run start` | Production build and server |
| `npm run typecheck` | Generate route types and check TypeScript |
| `npm test` | Unit tests |
| `npm run narration:prepare` | Offline narration tool; lists what needs preparing unless given `--generate` |

## Layout

- `app/` routes: the shelf, the lesson, and the tutor and voice endpoints
- `components/` interface
- `content/schema.ts` shared lesson types and validator; `content/library.ts` the shelf
- `content/lessons/<lesson>/` text, questions, practice, evidence and narration manifest
- `public/lessons/<lesson>/` illustrations and recordings
- `lib/` progress, review, narration, tutor and voice logic (currently bound to the one lesson through `lib/lesson.ts`)

Recordings are prepared ahead of time; nothing is generated during a build.
