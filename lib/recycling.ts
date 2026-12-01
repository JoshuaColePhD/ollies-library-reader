import { lesson } from './lesson';
import { correctAnswer, itemRevision, validAnswer, type Concept, type ItemAnswer, type ItemEvent, type ItemLog } from './items';
export const family = (id: string) => id.replace(/-[a-z]$/, '');
export function showItem(log: ItemLog, key: string, itemId: string, now = Date.now()): ItemLog {
  const item = lesson.items[itemId];
  if (!item || log[key]) return log;
  return { ...log, [key]: { itemId, shown: now, concept: item.concept, format: item.format, revision: itemRevision(item) } };
}
export function answerItem(log: ItemLog, key: string, itemId: string, answer: ItemAnswer, now = Date.now()): ItemLog {
  const item = lesson.items[itemId];
  if (!item || !validAnswer(item, answer) || log[key]?.answer !== undefined || (log[key] && log[key].itemId !== itemId)) return log;
  return { ...showItem(log, key, itemId, now), [key]: { ...(log[key] || { itemId, shown: now, concept: item.concept, format: item.format }), revision: itemRevision(item), answer, correct: correctAnswer(item, answer), timestamp: now } };
}
export const coreKey = (itemId: string) => `scene:${itemId}`;
export const answered = (log: ItemLog, key: string) => log[key]?.answer !== undefined;
export function missedConcepts(log: ItemLog) { return new Set(Object.values(log).filter(e => e.correct === false).map(e => e.concept)); }
export function formatsSeen(log: ItemLog, concept: Concept) { return new Set(Object.values(log).filter(e => e.concept === concept).map(e => e.format)); }
export function sealItems(chapter: number, log: ItemLog) {
  const section = lesson.sections[chapter];
  const retries = section.slides.flatMap(scene => log[coreKey(scene.questionId)]?.correct === false && lesson.items[scene.questionId].retryId ? [lesson.items[scene.questionId].retryId!] : []);
  return [...new Set([...retries, ...section.seal.always])];
}
function candidates(log: ItemLog, used: Set<string>, concept?: Concept) {
  const missed = Object.values(log).filter(e => e.correct === false && (!concept || e.concept === concept));
  const families = new Set(missed.map(e => family(e.itemId)));
  const seen = new Set(Object.values(log).map(e => e.itemId));
  return Object.keys(lesson.items).filter(id => families.has(family(id)) && !seen.has(id) && !used.has(id));
}
export function caseFileItems(log: ItemLog) {
  // Only story, warm-up and seal attempts personalize the first Case File.
  const storyLog = Object.fromEntries(Object.entries(log).filter(([key]) => /^(scene:|warmup:|seal:)/.test(key)));
  const used = new Set<string>();
  return lesson.caseFile.map((slot, index) => {
    const reservedDefaults = new Set(lesson.caseFile.slice(index + 1).map(s => s.default));
    const pool = candidates(storyLog, used, slot.concept);
    const picked = pool.find(id => !reservedDefaults.has(id)) || slot.default;
    used.add(picked); return picked;
  });
}
export function revisitItems(key: 'day1' | 'day7', log: ItemLog) {
  const used = new Set<string>();
  const selected: string[] = [];
  const observedFormats = new Map<Concept, Set<string>>();
  for (const concept of Object.keys(lesson.concepts) as Concept[]) observedFormats.set(concept, formatsSeen(log, concept));
  while (selected.length < lesson.revisits[key].size) {
    const pool = candidates(log, used).sort((a, b) => Number(observedFormats.get(lesson.items[a].concept)!.has(lesson.items[a].format)) - Number(observedFormats.get(lesson.items[b].concept)!.has(lesson.items[b].format)));
    const id = pool[0]; if (!id) break;
    selected.push(id); used.add(id); observedFormats.get(lesson.items[id].concept)!.add(lesson.items[id].format);
  }
  for (const id of [...lesson.revisits[key].defaults, ...Object.keys(lesson.items)]) {
    if (selected.length === lesson.revisits[key].size) break;
    if (!used.has(id)) { selected.push(id); used.add(id); }
  }
  return selected;
}
export function reviewUnlock(completedAt: number | undefined, key: 'day1' | 'day7') {
  if (!completedAt || !Number.isFinite(completedAt)) return undefined;
  const date = new Date(completedAt);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + (key === 'day1' ? 1 : 7));
  if (key === 'day1') while ([0, 6].includes(date.getDay())) date.setDate(date.getDate() + 1);
  return date.getTime();
}
export function restoreItemLog(value: unknown): ItemLog {
  const result: ItemLog = {};
  if (!value || typeof value !== 'object') return result;
  for (const [key, raw] of Object.entries(value).slice(0, 500)) {
    if (!raw || typeof raw !== 'object') continue;
    const event = raw as ItemEvent; const item = lesson.items[event.itemId];
    // An answer belongs to the wording the reader actually saw.
    if (item && event.revision !== itemRevision(item)) continue;
    if (!item || !Number.isFinite(event.shown) || event.shown <= 0) continue;
    const base = { itemId: event.itemId, shown: event.shown, concept: item.concept, format: item.format, revision: itemRevision(item) };
    result[key] = validAnswer(item, event.answer) && Number.isFinite(event.timestamp) && event.timestamp! >= event.shown ? { ...base, answer: event.answer, correct: correctAnswer(item, event.answer), timestamp: event.timestamp } : base;
  }
  return result;
}
