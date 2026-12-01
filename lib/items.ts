import type { Concept, Item } from '@/content/schema';
export type { Concept, Item } from '@/content/schema';
export type ItemAnswer = string | boolean | Record<string, string>;
export type ItemEvent = { itemId: string; shown: number; answer?: ItemAnswer; correct?: boolean; timestamp?: number; format: Item['format']; concept: Concept; revision?: string };
export type ItemLog = Record<string, ItemEvent>;
export type ReviewKey = `seal:${string}` | 'caseFile' | 'day1' | 'day7';

export function itemPrompt(item: Item) { return item.format === 'tf' ? item.statement : item.format === 'fill' ? item.sentence : item.prompt; }
/** Fingerprint of the wording, so a saved answer never attaches to a rewritten question. */
export function itemRevision(item: Item) {
  let hash = 2166136261;
  for (const char of JSON.stringify(item)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16);
}
export function validAnswer(item: Item, answer: unknown): answer is ItemAnswer {
  if (item.format === 'tf') return typeof answer === 'boolean';
  if (item.format === 'match') {
    return !!answer && typeof answer === 'object' && !Array.isArray(answer) && Object.keys(answer).length === item.pairs.length && item.pairs.every(p => item.pairs.some(r => r.right === (answer as Record<string, unknown>)[p.left]));
  }
  return typeof answer === 'string' && item.options.some(option => option.text === answer);
}
export function correctAnswer(item: Item, answer: ItemAnswer) {
  if (!validAnswer(item, answer)) return false;
  if (item.format === 'tf') return answer === item.answer;
  if (item.format === 'match') return item.pairs.every(p => (answer as Record<string, string>)[p.left] === p.right);
  return item.options.some(option => option.correct && option.text === answer);
}
export function answerKey(item: Item) {
  if (item.format === 'tf') return item.answer ? 'True' : 'False';
  if (item.format === 'match') return item.pairs.map(p => `${p.left} → ${p.right}`).join('; ');
  return item.options.find(o => o.correct)!.text;
}
