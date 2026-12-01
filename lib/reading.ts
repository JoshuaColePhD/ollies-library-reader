import { lesson } from './lesson';
import { canComplete, sceneQuestionsComplete, type Progress } from './progress';

export function unlockedChapter(progress: Progress) {
  const index = lesson.sections.findIndex((_, i) => !canComplete(progress, i));
  return index < 0 ? lesson.sections.length - 1 : index;
}
/** Index of the last scene the reader may see in a chapter. */
export function visibleThrough(progress: Progress, chapter: number) {
  const section = lesson.sections[chapter];
  const gate = section.slides.findIndex(s => !progress.visited.includes(s.id));
  return Math.max(0, Math.min(progress.revealed[section.id] ?? 0, gate < 0 ? section.slides.length - 1 : gate));
}
export function revealNext(progress: Progress, chapter: number): Progress {
  if (chapter > unlockedChapter(progress)) return progress;
  const section = lesson.sections[chapter];
  const frontier = visibleThrough(progress, chapter);
  const scene = section.slides[frontier];
  if (!sceneQuestionsComplete(progress, scene.id)) return progress;
  const next = Math.min(frontier + 1, section.slides.length - 1);
  return {
    ...progress, started: true,
    visited: progress.visited.includes(scene.id) ? progress.visited : [...progress.visited, scene.id],
    cursor: { chapter, slide: next }, revealed: { ...progress.revealed, [section.id]: next },
  };
}
