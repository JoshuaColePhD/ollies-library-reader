import { lesson, sceneQuestion } from '../lib/lesson';
import { freshProgress, recordAnswer, syncCompletion, type Progress } from '../lib/progress';
import { revealNext } from '../lib/reading';
import type { ItemAnswer } from '../lib/items';

export function right(id: string): ItemAnswer {
  const item = lesson.items[id];
  return item.format === 'tf' ? item.answer : item.format === 'match' ? Object.fromEntries(item.pairs.map(p => [p.left, p.right])) : item.options.find(o => o.correct)!.text;
}
export const reader = (): Progress => freshProgress(42);
export function finishChapter(progress: Progress, chapter: number): Progress {
  return syncCompletion(lesson.sections[chapter].slides.reduce((p, scene) => {
    const q = sceneQuestion(scene);
    return revealNext(recordAnswer(p, q, q.correctIndex), chapter);
  }, progress));
}
export const finished = () => lesson.sections.reduce((p, _, i) => finishChapter(p, i), reader());
/** Reads up to and including the reveal of a scene. */
export function reach(sceneId: string): Progress {
  let p = reader();
  for (const [i, section] of lesson.sections.entries()) for (const scene of section.slides) {
    if (scene.id === sceneId) return p;
    const q = sceneQuestion(scene);
    p = syncCompletion(revealNext(recordAnswer(p, q, q.correctIndex), i));
  }
  throw new Error('Unknown scene');
}
