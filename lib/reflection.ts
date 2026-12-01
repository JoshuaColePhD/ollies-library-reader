import { clues } from '@/content/lessons/cask-of-amontillado/activities';
import type { Progress } from './progress';
export function reflectionReady(progress: Progress) {
  const selected = clues.filter(c => progress.reflectionClues.includes(c.id) && progress.collectedClues.includes(c.id));
  return progress.reflection.trim().split(/\s+/).length >= 12 && selected.length >= 1;
}
