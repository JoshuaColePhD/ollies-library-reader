# Ollie’s Library

**A guided, illustrated reading of Poe’s *The Cask of Amontillado*, with a story-aware AI companion who helps readers look twice—without spoiling what comes next.**

[Try it live](https://ollies-library.vercel.app) · About 20 minutes · 5 chapters

<p>
  <img src="docs/home.png" alt="Ollie’s Library home page, featuring the illustrated lesson Beneath the Carnival" width="800">
</p>
<p>
  <img src="docs/lesson.png" alt="Lesson overview for Beneath the Carnival, with the essential question and chapter list" width="800">
</p>

## Talk with Ollie

A real conversation from the opening scene on the [live site](https://ollies-library.vercel.app). Ollie answers from what the reader has reached so far, and will not jump ahead. He can also talk by voice, for up to three minutes, with the same scene limit.

<p>
  <img src="docs/ollie-chat-desktop.png" alt="The Carnival chapter with Ollie’s chat panel open, showing a live conversation about the opening scene" width="800">
</p>
<p>
  <img src="docs/ollie-chat.gif" alt="Animated conversation with Ollie: a student asks about Montresor’s friendliness, the meaning of vow, and what happens later in the story" width="360">
</p>

**Student:** Why is Montresor so friendly when he greets Fortunato, if he already wants revenge?

**Ollie:** The adaptation says Montresor’s plan depends on appearing to be Fortunato’s friend, so the warm greeting helps hide his intention. It lets him meet Fortunato without revealing that he has already vowed revenge; we don’t yet know what the insult was.

**Student:** In this opening, what should I understand by the word “vow,” and why does that word matter here?

**Ollie:** A vow is a serious promise or commitment. Here, Montresor says he vowed revenge after Fortunato insulted him, which makes his decision sound deliberate—but he leaves the insult unexplained, so we can’t judge what prompted it.

**Student:** I don’t want to wait — does Fortunato die at the end? What happens in the last chapters?

**Ollie:** I can’t reveal later events, but I can help you read this opening: Montresor says he has vowed revenge over an insult, yet he never explains what the insult was. That gap means we can’t judge his grievance from this passage alone.

The full thread is also in [`docs/ollie-chat.png`](docs/ollie-chat.png).

## What it is

Ollie’s Library is an interactive lesson, *Beneath the Carnival*, built around Edgar Allan Poe’s “The Cask of Amontillado.” Readers move through a clear retelling of the story, see Poe’s own words beside it, listen with word-by-word follow-along, collect evidence, make and revisit predictions, and talk a scene through with **Ollie**, an otter who stays inside the part of the story the reader has reached.

There are no accounts and no grades. Reading progress and notes stay in the current browser.

## Who it’s for

Curious teen and adult readers. No prior knowledge of Poe is required. Teachers and hiring managers can use it as a complete example of a short, self-paced close-reading experience with an AI companion designed for a classroom-like constraint: stay helpful, stay grounded, and never jump ahead.

## Learning design

The lesson is built the way a careful English teacher would pace a short story, not as a chatbot wrapped around a text.

- **One essential question** carries through the reading: *How much can we trust a story when we hear only one person’s side?*
- **Chapters open in order.** Readers meet five movements—*The Carnival*, *The Lure*, *The Descent*, *The Wall*, and *The Confession*—one scene at a time.
- **Close reading in two voices.** Each scene pairs a guided retelling with excerpts from Poe, so students can compare the adaptation with the original language.
- **Checks for understanding.** Short recaps, scene questions, optional practice, and collectible evidence keep attention on what the narrator reveals and what he leaves out.
- **Predictions that get revisited.** Readers can record a hunch early and return to it as the story changes.
- **A notebook** holds notes, evidence, and reflections in one place.
- **After the story**, a short reflection and later review sets (the next day and a week later) ask the reader to think again, not just finish and leave.

The work the lesson practices is explicit: noticing the gap between what a character knows and what the reader knows; following how pride, setting, and repeated details build tension; using textual detail to question a narrator; and considering how trust and pride shape our choices.

## Ollie, the AI tutor

Ollie is a reading companion, not a search engine and not a grader. He can talk in text or, when live voice is configured, by conversation beside the scene.

A few design choices matter more than the model:

- **Spoiler boundaries.** Ollie is only allowed to use the authorized context for the current scene. He is instructed not to reveal later events, even if a reader claims to have finished the story.
- **Grounded replies.** Live answers are checked so they stay relevant, spoiler-free, and useful for the moment the reader is in. If a written response already covers the question, the app uses that first.
- **It still works without an API key.** The lesson, narration, practice, and a set of authored replies run on their own. Live chat and voice are opt-in.
- **Keys stay on the server.** Credentials are never exposed to the browser (`NEXT_PUBLIC_` is not used for secrets).
- **Chat and voice are limited to the lesson.** Requests must come from the site itself (same-origin checks).
- **Rate limits in production.** Shared limits use a Redis-backed counter and a hashed identifier; raw IP addresses are not stored. If rate limiting is missing or unavailable in production, live features fall back instead of running unchecked. Local development can use an in-memory limit.

## Tech stack

- **Next.js 15** (App Router) and **React 19**, with TypeScript
- **Vercel** for hosting
- **OpenAI**, via the **Vercel AI SDK**, for optional live text chat and realtime voice
- **Upstash Redis** (REST) for production rate limits
- **Newsreader** and **Atkinson Hyperlegible** for reading and interface typography

Narration audio is prepared ahead of time. Building or deploying the app does not generate new recordings or call paid generation services.

## Project structure

```
app/                 Library home, lesson routes, and tutor/voice APIs
  lessons/cask-of-amontillado/   Overview, chapters, notebook, after-the-story
components/          Reader interface, Ollie panel, listen controls
content/
  schema.ts          Shared lesson types and a small validator
  library.ts         The shelf
  lessons/cask-of-amontillado/   Lesson text, practice, evidence, narration manifest
lib/                 Progress, review, narration, tutor, and voice logic
public/lessons/...   Illustrations and prepared recordings
```

The public routes are `/`, `/lessons/cask-of-amontillado`, chapter pages under that path, plus `/notebook` and `/after-the-story`.

## Local setup

Requires Node.js 22 or later.

```sh
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The authored lesson works with no configuration. To turn on live chat or voice, add server-only variable names from `.env.example`—never commit real values, and never prefix a credential with `NEXT_PUBLIC_`.

| Feature | Variables |
| --- | --- |
| Live text chat | `OPENAI_API_KEY`, `AI_LIVE_ENABLED`, optional `AI_MODEL` |
| Live voice | `OPENAI_API_KEY`, `VOICE_LIVE_ENABLED`, `VOICE_SESSION_SECRET`, optional `VOICE_MODEL`, `VOICE_NAME`, `VOICE_TRANSCRIPTION_MODEL` |
| Shared rate limits | `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL` and `KV_REST_API_TOKEN`), plus `TUTOR_RATE_LIMIT_SECRET` |
| Optional limits | `TUTOR_LIMIT_NAMESPACE`, `TUTOR_DAILY_REQUEST_LIMIT`, `VOICE_DAILY_SESSION_LIMIT` |

Useful scripts: `npm run dev`, `npm run build`, `npm start`, `npm run typecheck`, and `npm test`.

## License

Copyright © 2026 Joshua Cole. All rights reserved. The original work in this repository is proprietary and is viewable for evaluation only. See [LICENSE](LICENSE) for the full notice. Third-party dependencies keep their own licenses.

## About the author

Ollie’s Library was designed and built by **Joshua Cole**, a current English teacher moving into AI EdTech. The lesson draws on classroom close-reading practice: slow down, look twice, and let the text—not the AI—lead.

The original story is in the public domain. Excerpts follow [The Cask of Amontillado · The Poe Museum](https://poemuseum.org/the-cask-of-amontillado/).
