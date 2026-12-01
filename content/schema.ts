/** Shared shape for every lesson folder in `content/lessons/`. */
export type Concept = string;

type ItemBase = { concept: Concept; retryId?: string; feedback?: string; explanation?: string; term?: Concept; hint?: string };
export type Option = { text: string; correct: boolean };
export type Item = ItemBase & (
  | { format: 'mc' | 'pick_poe' | 'odd_one_out'; prompt: string; options: Option[] }
  | { format: 'fill'; sentence: string; options: Option[] }
  | { format: 'tf'; statement: string; answer: boolean }
  | { format: 'match'; prompt: string; pairs: { left: string; right: string }[] }
);

export type StorySlide = {
  id: string; type: 'story'; title: string; paragraphs: string[]; takeaways: [string, string];
  art: string; artAlt: string; skill: string;
  introduction?: string; narrativeLabel?: string;
  reflection?: { prompt: string; options: [string, string, string] };
  /** Exact excerpts from the original text, kept separate from the retelling. */
  poe: string[]; supplementalPoe?: string[]; glosses: string[]; questionId: string;
  clue: { id: string; text: string; title: string; concept: Concept } | null;
  prediction: { id: string; phase: 'initial' | 'revisit'; prompt?: string } | null;
};

export type Section = {
  id: string; number: number; title: string; subtitle: string; art: string; skill: string; slides: StorySlide[];
  hook: string; warmup: string | null; seal: { title: string; always: string[]; teaser: string | null };
  deeper: { explore: string; practice: string; apLens: string };
  /** The closing chapter moves its questions to the page after the story. */
  reviewAfterStory?: boolean;
};

export type Lesson = {
  id: string; title: string; subtitle: string; author: string; targetAudience: string; estimatedMinutes: number;
  essentialQuestion: string; learningObjectives: string[]; contentVersion: string; sections: Section[];
  poeSource: { label: string; url: string };
  concepts: Record<Concept, { name: string; kind: 'term' | 'tracked'; definition: string }>;
  glossary: Record<string, string>; items: Record<string, Item>;
  predictions: Record<string, { prompt: string; options: string[] }>;
  caseFile: { concept: Concept; default: string }[];
  clueMatch: { prompt: string; pairs: { clueId: string; concept: Concept }[] };
  reflection: { prompt: string; starter: string; length: string; requirement: string; showPredictionComparison: string[] };
  revisits: Record<'day1' | 'day7', { unlock: string; size: number; defaults: string[] }>;
};

/** What the library home needs to know about a lesson. */
export type LibraryEntry = {
  id: string; href: string; title: string; original: string; author: string; description: string;
  cover: string; coverAlt: string; chapters: number; estimatedMinutes: number;
};

/** Checks references as well as shape, so a broken lesson fails at build time. */
export function validateLesson(value: unknown): Lesson {
  const lesson = value as Lesson;
  const problems: string[] = [];
  const need = (ok: unknown, message: string) => { if (!ok) problems.push(message); };
  if (!lesson || typeof lesson !== 'object') throw new Error('Lesson is not an object.');
  for (const key of ['id', 'title', 'author', 'contentVersion', 'essentialQuestion'] as const) need(typeof lesson[key] === 'string' && lesson[key], `Missing ${key}`);
  need(Array.isArray(lesson.sections) && lesson.sections.length, 'Missing sections');
  need(lesson.items && lesson.concepts && lesson.glossary, 'Missing items, concepts or glossary');
  if (problems.length) throw new Error(`Invalid lesson: ${problems.join('; ')}`);
  const item = (id: string, where: string) => need(lesson.items[id], `${where}: unknown item ${id}`);
  const ids = new Set<string>();
  for (const section of lesson.sections) {
    need(Array.isArray(section.slides) && section.slides.length, `${section.id}: no scenes`);
    if (section.warmup) item(section.warmup, section.id);
    section.seal.always.forEach(id => item(id, section.id));
    for (const scene of section.slides) {
      need(!ids.has(scene.id), `Duplicate scene ${scene.id}`); ids.add(scene.id);
      need(scene.paragraphs?.length && scene.poe?.length, `${scene.id}: missing text`);
      need(scene.takeaways?.length === 2, `${scene.id}: needs two recap bullets`);
      need(scene.art && scene.artAlt, `${scene.id}: missing illustration`);
      item(scene.questionId, scene.id);
      for (const term of scene.glosses) need(lesson.glossary[term], `${scene.id}: unknown glossary term ${term}`);
      if (scene.clue) need([...scene.poe, ...(scene.supplementalPoe ?? [])].some(p => p.includes(scene.clue!.text)), `${scene.id}: clue is not in the passage`);
      if (scene.prediction) need(lesson.predictions[scene.prediction.id], `${scene.id}: unknown prediction`);
    }
  }
  for (const [id, entry] of Object.entries(lesson.items)) {
    need(lesson.concepts[entry.concept], `${id}: unknown concept`);
    if (entry.retryId) item(entry.retryId, id);
    if ('options' in entry) need(entry.options.filter(o => o.correct).length === 1, `${id}: needs one correct option`);
  }
  lesson.caseFile.forEach(slot => item(slot.default, 'caseFile'));
  if (problems.length) throw new Error(`Invalid lesson: ${problems.join('; ')}`);
  return lesson;
}
