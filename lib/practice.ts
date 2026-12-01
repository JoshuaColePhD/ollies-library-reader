import { practiceActivities } from '@/content/lessons/cask-of-amontillado/practice';
import { lesson, questionSlides } from './lesson';
import type { Progress } from './progress';

export type PracticeResponse = { evidenceSceneId: string; evidenceSceneIds?: string[]; explanation: string; savedAt: number };
export type PracticeRecord = { draft?: Omit<PracticeResponse, 'savedAt'>; responses: PracticeResponse[] };
export type HelpFeedback = { sceneId: string; value: 'helpful' | 'confused'; at: number };
export type PracticeState = { version: 1; records: Record<string, PracticeRecord>; feedback: HelpFeedback[] };
export type PracticeInput = { activityId: string; evidenceSceneId?: string; evidenceSceneIds?: string[]; explanation?: string };
const pages = lesson.sections.flatMap(s => s.slides);
export const freshPractice = (): PracticeState => ({ version: 1, records: {}, feedback: [] });
export function practiceAtBoundary(id: string, sceneId: string) {
  const activity = practiceActivities.find(a => a.id === id);
  const boundary = pages.findIndex(s => s.id === sceneId);
  return activity && boundary >= pages.findIndex(s => s.id === activity.unlockSceneId) ? activity : undefined;
}
export function parsePractice(value: unknown, sceneId: string): PracticeInput | undefined {
  if (value === undefined) return;
  if (!value || typeof value !== 'object') throw new Error('Invalid practice.');
  const v = value as Record<string, unknown>;
  const activity = typeof v.activityId === 'string' && practiceAtBoundary(v.activityId, sceneId);
  if (!activity || (v.evidenceSceneId !== undefined && !activity.evidenceSceneIds.includes(String(v.evidenceSceneId))) || (v.explanation !== undefined && (typeof v.explanation !== 'string' || v.explanation.length > 800))) throw new Error('Practice is not available at this scene.');
  if (v.evidenceSceneIds !== undefined && (!Array.isArray(v.evidenceSceneIds) || v.evidenceSceneIds.length > 5 || v.evidenceSceneIds.some(id => typeof id !== 'string' || !activity.evidenceSceneIds.includes(id)))) throw new Error('Invalid evidence selection.');
  return { activityId: activity.id, evidenceSceneIds: v.evidenceSceneIds as string[] | undefined, evidenceSceneId: v.evidenceSceneId as string | undefined, explanation: v.explanation as string | undefined };
}
export function restorePractice(value: unknown): PracticeState {
  const result = freshPractice();
  if (!value || typeof value !== 'object' || (value as PracticeState).version !== 1) return result;
  const v = value as PracticeState;
  for (const a of practiceActivities) {
    const record = v.records?.[a.id];
    if (!record) continue;
    const valid = (r: unknown, draft = false): r is PracticeResponse => {
      if (!r || typeof r !== 'object') return false;
      const row = r as PracticeResponse;
      if (typeof row.explanation !== 'string' || row.explanation.length > 800 || !(a.evidenceSceneIds.includes(row.evidenceSceneId) || draft && row.evidenceSceneId === '')) return false;
      const ids = row.evidenceSceneIds ?? (row.evidenceSceneId ? [row.evidenceSceneId] : []);
      if (!Array.isArray(ids) || ids.some(id => !a.evidenceSceneIds.includes(id)) || new Set(ids).size !== ids.length) return false;
      return draft || (row.explanation.trim().length > 0 && ids.length >= (a.minEvidence || 1) && ((a.minEvidence || 1) === 1 || new Set(ids.map(id => id.split('.')[0])).size >= 2));
    };
    result.records[a.id] = {
      responses: Array.isArray(record.responses) ? record.responses.filter(r => valid(r) && Number.isFinite(r.savedAt)).slice(0, 2) : [],
      ...(valid(record.draft, true) ? { draft: { evidenceSceneId: record.draft.evidenceSceneId, evidenceSceneIds: record.draft.evidenceSceneIds, explanation: record.draft.explanation } } : {}),
    };
  }
  result.feedback = Array.isArray(v.feedback) ? v.feedback.filter(f => f && pages.some(p => p.id === f.sceneId) && ['helpful', 'confused'].includes(f.value) && Number.isFinite(f.at)).slice(-100) : [];
  return result;
}
export function choosePractice(chapterId: string, progress: Progress, state: PracticeState) {
  return practiceActivities.filter(a => a.chapterId === chapterId).sort((a, b) => {
    const rank = (id: string, questionId: string) => {
      const r = state.records[id];
      const q = questionSlides.find(s => s.id === questionId);
      if (r?.draft && r.responses.length < 2) return 0;
      if (r?.responses.length) return 3;
      return q?.type === 'question' && progress.attempts[q.id]?.some(choice => choice !== q.correctIndex) ? 1 : 2;
    };
    return rank(a.id, a.questionId) - rank(b.id, b.questionId);
  })[0];
}
export function savePractice(state: PracticeState, input: PracticeInput, sceneId: string, now = Date.now()): PracticeState {
  const valid = parsePractice(input, sceneId);
  if (!valid?.evidenceSceneId || !valid.explanation?.trim()) return state;
  const activity = practiceActivities.find(a => a.id === valid.activityId)!;
  const ids = [...new Set(valid.evidenceSceneIds || [valid.evidenceSceneId])];
  if (ids.length < (activity.minEvidence || 1) || ((activity.minEvidence || 1) > 1 && new Set(ids.map(id => id.split('.')[0])).size < 2)) return state;
  const previous = state.records[valid.activityId]?.responses ?? [];
  if (previous.length >= 2) return state;
  return { ...state, records: { ...state.records, [valid.activityId]: { responses: [...previous, { evidenceSceneId: valid.evidenceSceneId, evidenceSceneIds: ids, explanation: valid.explanation.trim(), savedAt: now }] } } };
}
