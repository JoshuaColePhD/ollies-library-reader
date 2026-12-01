import { lesson } from './lesson';
import { clues, predictions, type PredictionPhase } from '@/content/lessons/cask-of-amontillado/activities';
import { evidence } from '@/content/lessons/cask-of-amontillado/evidence';
import { validSelectedExcerpt, normalizeExcerpt } from './chat-sources';
import type { Progress } from './progress';
export type CoachingIntent = 'explain' | 'evidence' | 'challenge';
export type PassageReference = { sceneId: string; text: string };
export type PredictionContext = { id: string; phase: PredictionPhase; choiceId: string; reason: string; committed: true };
export type CoachingInput = { intent?: CoachingIntent; selectedPassage?: PassageReference; collectedClueIds?: string[]; predictions?: PredictionContext[] };
const pages = lesson.sections.flatMap(s => s.slides);
export function filterCoaching(currentId: string, input: CoachingInput) {
  const boundary = pages.findIndex(s => s.id === currentId);
  const allowed = (id: string) => { const index = pages.findIndex(s => s.id === id); return index >= 0 && index <= boundary; };
  const selected = input.selectedPassage;
  const validSelection = selected && validSelectedExcerpt(currentId, selected);
  return {
    intent: input.intent,
    selectedPassage: validSelection ? { ...selected, text: normalizeExcerpt(selected.text) } : undefined,
    // Clue interpretations reuse checkpoint feedback. Keep that answer material
    // out of model context, even when the reader has already collected the card.
    clues: clues.filter(c => input.collectedClueIds?.includes(c.id) && allowed(c.sceneId)).map(c => ({ id: c.id, sceneId: c.sceneId, title: c.title, quote: evidence[c.sceneId].quote })),
    predictions: (input.predictions ?? []).flatMap(response => {
      const definition = predictions.find(p => p.id === response.id);
      const sceneId = response.phase === 'revisit' ? definition?.revisitSceneId : definition?.sceneId;
      const option = definition?.options.find(o => o.id === response.choiceId);
      return response.committed === true && sceneId && allowed(sceneId) && option ? [{ id: response.id, phase: response.phase, sceneId, reading: option.label, studentReason: response.reason.slice(0, 600) }] : [];
    }),
  };
}
export function coachingFromProgress(progress: Progress, sceneId: string): CoachingInput {
  const responses: PredictionContext[] = [];
  for (const [id, record] of Object.entries(progress.predictions)) for (const phase of ['original', 'revisit'] as const) {
    const response = record[phase];
    if (response?.committed) responses.push({ id, phase, choiceId: response.choiceId, reason: response.reason, committed: true });
  }
  const filtered = filterCoaching(sceneId, { collectedClueIds: progress.collectedClues, predictions: responses });
  return { collectedClueIds: filtered.clues.map(c => c.id), predictions: responses.filter(r => filtered.predictions.some(p => p.id === r.id && p.phase === r.phase)) };
}
export function parseCoaching(v: Record<string, unknown>): CoachingInput {
  const intent = ['explain', 'evidence', 'challenge'].includes(String(v.intent)) ? v.intent as CoachingIntent : undefined;
  let selectedPassage: PassageReference | undefined;
  if (v.selectedPassage && typeof v.selectedPassage === 'object') {
    const p = v.selectedPassage as Record<string, unknown>;
    if (typeof p.sceneId === 'string' && typeof p.text === 'string' && p.text.length <= 600) selectedPassage = { sceneId: p.sceneId, text: p.text };
  }
  const collectedClueIds = Array.isArray(v.collectedClueIds) ? [...new Set(v.collectedClueIds.filter((id): id is string => typeof id === 'string'))].slice(0, 5) : [];
  const responses: PredictionContext[] = [];
  if (Array.isArray(v.predictions)) for (const p of v.predictions.slice(0, 6)) {
    if (p && typeof p === 'object' && typeof p.id === 'string' && ['original', 'revisit'].includes(p.phase) && typeof p.choiceId === 'string' && typeof p.reason === 'string' && p.committed === true && !responses.some(r => r.id === p.id && r.phase === p.phase)) responses.push({ id: p.id, phase: p.phase, choiceId: p.choiceId, reason: p.reason.slice(0, 600), committed: true });
  }
  return { intent, selectedPassage, collectedClueIds, predictions: responses };
}
