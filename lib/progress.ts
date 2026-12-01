import { lesson, questionSlides, reflectionScenes, sceneCheckRequired, sectionOf, stories, type QuestionSlide } from './lesson';
import { activityAtScene, clues, predictions, type PredictionPhase } from '@/content/lessons/cask-of-amontillado/activities';
import { freshPractice, restorePractice, type PracticeState } from './practice';
import { answered, answerItem, caseFileItems, coreKey, restoreItemLog, reviewUnlock, revisitItems, sealItems, showItem } from './recycling';
import type { ItemAnswer, ItemLog, ReviewKey } from './items';

export const STORAGE_KEY = 'ollies-library:cask-of-amontillado:v1';
export type Cursor = { chapter: number; slide: number };
export type PredictionAnswer = { choiceId: string; reason: string; committed: boolean };
export type PredictionRecord = Partial<Record<PredictionPhase, PredictionAnswer>>;
export type Progress = {
  version: 1; seed: number; cursor: Cursor; started: boolean; attempts: Record<string, number[]>;
  visited: string[]; revealed: Record<string, number>; completed: string[]; completedAt?: number;
  contextAnswered: string[]; contextResponses: Record<string, string>; notes: Record<string, string>;
  collectedClues: string[]; predictions: Record<string, PredictionRecord>;
  itemLog: ItemLog; reviewPlans: Partial<Record<ReviewKey, string[]>>; practice: PracticeState;
  reflection: string; reflectionClues: string[]; reflectionSaved: boolean; clueMatches: Record<string, string>;
};

export function freshProgress(seed = 1): Progress {
  return {
    version: 1, seed, cursor: { chapter: 0, slide: 0 }, started: false, attempts: {}, visited: [],
    revealed: Object.fromEntries(lesson.sections.map(s => [s.id, 0])), completed: [],
    contextAnswered: [], contextResponses: {}, notes: {}, collectedClues: [], predictions: {},
    itemLog: {}, reviewPlans: {}, practice: freshPractice(),
    reflection: '', reflectionClues: [], reflectionSaved: false, clueMatches: {},
  };
}

export function solved(question: QuestionSlide, attempts: Progress['attempts']) { return (attempts[question.id] ?? []).includes(question.correctIndex); }

/** Stable per-reader shuffle, so options keep their place between visits. */
export function optionOrder(id: string, length: number, seed: number): number[] {
  let hash = seed >>> 0;
  for (const character of id) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0;
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    hash ^= hash << 13; hash ^= hash >>> 17; hash ^= hash << 5;
    const j = (hash >>> 0) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function recordItem(progress: Progress, key: string, id: string, answer?: ItemAnswer): Progress {
  const itemLog = answer === undefined ? showItem(progress.itemLog, key, id) : answerItem(progress.itemLog, key, id, answer);
  if (itemLog === progress.itemLog) return progress;
  const question = questionSlides.find(q => q.id === id);
  const attempts = key === coreKey(id) && question && typeof answer === 'string'
    ? { ...progress.attempts, [id]: [question.options.indexOf(answer)] } : progress.attempts;
  return { ...progress, itemLog, attempts };
}
export function recordAnswer(progress: Progress, question: QuestionSlide, index: number) {
  return question.options[index] ? recordItem(progress, coreKey(question.id), question.id, question.options[index]) : progress;
}

export function sceneAnswered(progress: Progress, sceneId: string) {
  const scene = stories.find(s => s.id === sceneId);
  return !!scene && answered(progress.itemLog, coreKey(scene.questionId));
}
export function sceneQuestionsComplete(progress: Progress, sceneId: string) {
  return stories.some(scene => scene.id === sceneId) && (!sceneCheckRequired(sceneId) || sceneAnswered(progress, sceneId));
}
export function considerSceneContext(progress: Progress, sceneId: string, response: string): Progress {
  const scene = stories.find(scene => scene.id === sceneId);
  if (!scene?.reflection || progress.contextAnswered.includes(sceneId) || !scene.reflection.options.includes(response)) return progress;
  return { ...progress, contextResponses: { ...progress.contextResponses, [sceneId]: response }, contextAnswered: [...progress.contextAnswered, sceneId] };
}

/** A chapter is complete once every scene is read and its required check answered. */
export function canComplete(progress: Progress, chapter: number) {
  return lesson.sections[chapter].slides.every(s => progress.visited.includes(s.id) && sceneQuestionsComplete(progress, s.id));
}
export function storyComplete(progress: Progress) { return lesson.sections.every((_, i) => canComplete(progress, i)); }
export function syncCompletion(progress: Progress, now = Date.now()): Progress {
  const completed: string[] = [];
  for (let i = 0; i < lesson.sections.length; i++) {
    if (!canComplete(progress, i)) break;
    completed.push(lesson.sections[i].id);
  }
  const completedAt = completed.length === lesson.sections.length ? progress.completedAt || now : undefined;
  return completed.join() === progress.completed.join() && completedAt === progress.completedAt ? progress : { ...progress, completed, completedAt };
}

export function beginReview(progress: Progress, key: ReviewKey, now = Date.now()): Progress {
  if (progress.reviewPlans[key]) return progress;
  let ids: string[];
  if (key.startsWith('seal:')) {
    const chapter = lesson.sections.findIndex(s => `seal:${s.id}` === key);
    if (chapter < 0 || !canComplete(progress, chapter)) return progress;
    ids = sealItems(chapter, progress.itemLog);
  } else {
    if (progress.completed.length !== lesson.sections.length) return progress;
    if (key === 'caseFile') ids = caseFileItems(progress.itemLog);
    else {
      const unlock = reviewUnlock(progress.completedAt, key as 'day1' | 'day7');
      if (!unlock || now < unlock) return progress;
      ids = revisitItems(key as 'day1' | 'day7', progress.itemLog);
    }
  }
  return { ...progress, reviewPlans: { ...progress.reviewPlans, [key]: ids } };
}

export function sceneAvailable(progress: Progress, sceneId: string) {
  const chapter = lesson.sections.findIndex(s => s.slides.some(p => p.id === sceneId));
  if (chapter < 0 || !lesson.sections.slice(0, chapter).every((_, i) => canComplete(progress, i))) return false;
  const section = lesson.sections[chapter];
  const index = section.slides.findIndex(s => s.id === sceneId);
  return index <= (progress.revealed[section.id] ?? 0) && section.slides.slice(0, index).every(s => progress.visited.includes(s.id));
}

export function collectClue(progress: Progress, clueId: string): Progress {
  const clue = clues.find(c => c.id === clueId);
  if (!clue || !sceneAvailable(progress, clue.sceneId) || progress.collectedClues.includes(clueId)) return progress;
  return { ...progress, collectedClues: [...progress.collectedClues, clueId] };
}

/** Saves a prediction once. A revisit needs the first reading it looks back on. */
export function recordPrediction(progress: Progress, sceneId: string, choiceId: string, reason: string): Progress {
  const activity = activityAtScene(sceneId);
  if (!activity || !sceneAvailable(progress, sceneId) || !activity.definition.options.some(o => o.id === choiceId)) return progress;
  const { definition, phase } = activity;
  const record = progress.predictions[definition.id] ?? {};
  if (record[phase]?.committed || (phase === 'revisit' && !record.original?.committed)) return progress;
  return { ...progress, predictions: { ...progress.predictions, [definition.id]: { ...record, [phase]: { choiceId, reason: reason.slice(0, 600), committed: true } } } };
}

const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const whole = (value: unknown) => Number.isInteger(value) ? value as number : 0;
const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));

/** Rebuilds progress from storage, trusting nothing that cannot be rechecked. */
export function restoreProgress(value: unknown, seed = 1): Progress {
  const fresh = freshProgress(seed);
  if (!value || typeof value !== 'object' || (value as Progress).version !== 1) return fresh;
  const v = value as Partial<Progress>;
  if (Number.isInteger(v.seed) && v.seed! > 0) fresh.seed = v.seed!;
  fresh.started = v.started === true;
  fresh.itemLog = restoreItemLog(v.itemLog);
  fresh.practice = restorePractice(v.practice);
  for (const q of questionSlides) {
    const event = fresh.itemLog[coreKey(q.id)];
    const index = typeof event?.answer === 'string' ? q.options.indexOf(event.answer) : -1;
    if (index >= 0) fresh.attempts[q.id] = [index];
  }
  const visited = strings(v.visited);
  for (const scene of stories) {
    if (visited.includes(scene.id)) fresh.visited.push(scene.id);
    const note = v.notes?.[scene.id];
    if (typeof note === 'string') fresh.notes[scene.id] = note.slice(0, 3000);
  }
  const reflected = strings(v.contextAnswered);
  for (const scene of reflectionScenes) {
    const response = v.contextResponses?.[scene.id];
    if (typeof response !== 'string' || !scene.reflection!.options.includes(response)) continue;
    fresh.contextResponses[scene.id] = response;
    if (reflected.includes(scene.id)) fresh.contextAnswered.push(scene.id);
  }
  for (const p of predictions) for (const phase of ['original', 'revisit'] as const) {
    const r = v.predictions?.[p.id]?.[phase];
    if (!r || r.committed !== true || !p.options.some(o => o.id === r.choiceId)) continue;
    if (phase === 'revisit' && !fresh.predictions[p.id]?.original) continue;
    fresh.predictions[p.id] = { ...fresh.predictions[p.id], [phase]: { choiceId: r.choiceId, reason: typeof r.reason === 'string' ? r.reason.slice(0, 600) : '', committed: true } };
  }
  for (const [key, ids] of Object.entries(v.reviewPlans ?? {})) {
    const unique = [...new Set(strings(ids))].filter(id => lesson.items[id]);
    const chapter = lesson.sections.findIndex(s => `seal:${s.id}` === key);
    const size = key === 'caseFile' ? lesson.caseFile.length : key === 'day1' || key === 'day7' ? lesson.revisits[key].size : undefined;
    const valid = chapter >= 0 ? unique.join() === sealItems(chapter, fresh.itemLog).join() : size !== undefined && unique.length === size;
    if (valid) fresh.reviewPlans[key as ReviewKey] = unique;
  }
  lesson.sections.forEach(section => {
    const gate = section.slides.findIndex(s => !fresh.visited.includes(s.id));
    fresh.revealed[section.id] = clamp(whole(v.revealed?.[section.id]), gate < 0 ? section.slides.length - 1 : gate);
  });
  const frontier = lesson.sections.findIndex((_, i) => !canComplete(fresh, i));
  const chapter = clamp(whole(v.cursor?.chapter), frontier < 0 ? lesson.sections.length - 1 : frontier);
  fresh.cursor = { chapter, slide: clamp(whole(v.cursor?.slide), fresh.revealed[lesson.sections[chapter].id]) };
  const collected = strings(v.collectedClues);
  fresh.collectedClues = clues.filter(c => collected.includes(c.id) && sceneAvailable(fresh, c.sceneId)).map(c => c.id);
  fresh.reflection = typeof v.reflection === 'string' ? v.reflection.slice(0, 6000) : '';
  const chosen = strings(v.reflectionClues);
  fresh.reflectionClues = fresh.collectedClues.filter(id => chosen.includes(id));
  fresh.reflectionSaved = v.reflectionSaved === true;
  for (const c of clues) if (fresh.collectedClues.includes(c.id) && Object.hasOwn(lesson.concepts, v.clueMatches?.[c.id] ?? '')) fresh.clueMatches[c.id] = v.clueMatches![c.id];
  fresh.completedAt = typeof v.completedAt === 'number' && Number.isFinite(v.completedAt) && v.completedAt > 0 ? v.completedAt : undefined;
  return syncCompletion(fresh);
}

export function loadProgress(storage: Pick<Storage, 'getItem'>, seed = 1) {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return freshProgress(seed);
  try { return restoreProgress(JSON.parse(raw), seed); } catch { return freshProgress(seed); }
}

/** One row per chapter for the stepper and table of contents. */
export function chapterStatus(progress: Progress) {
  const first = lesson.sections.findIndex((_, i) => !canComplete(progress, i));
  const frontier = first < 0 ? lesson.sections.length : first;
  return lesson.sections.map((section, index) => ({
    complete: index < frontier, current: index === frontier, locked: index > frontier,
    read: section.slides.filter(scene => progress.visited.includes(scene.id)).length, total: section.slides.length,
  }));
}
export function readingCompletion(progress: Progress) {
  return Math.round(stories.filter(s => progress.visited.includes(s.id)).length / stories.length * 100);
}
/** Where “Continue” should go. */
export function resumeChapter(progress: Progress) {
  const status = chapterStatus(progress);
  const frontier = status.findIndex(s => s.current);
  const cursor = progress.cursor.chapter;
  return lesson.sections[frontier < 0 || (!status[cursor].complete && !status[cursor].locked) ? cursor : frontier];
}
export { sectionOf };
