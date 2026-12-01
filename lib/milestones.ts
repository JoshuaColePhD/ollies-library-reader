import { clues } from '@/content/lessons/cask-of-amontillado/activities';
import { lesson, reflectionScenes } from './lesson';
import type { Progress } from './progress';

export type Milestone = { id: string; title: string; criterion: string; value: number; target: number; earned: boolean };

/** Small, honest records of reading. Nothing here gates the story. */
export function milestones(progress: Progress): Milestone[] {
  const make = (id: string, title: string, criterion: string, value: number, target: number): Milestone => ({ id, title, criterion, value: Math.min(value, target), target, earned: value >= target });
  return [
    ...lesson.sections.map(section => make(`chapter:${section.id}`, section.seal.title,
      section.reviewAfterStory ? 'Read both closing scenes.' : `Read every scene of ${section.title} and answer its checks.`,
      progress.completed.includes(section.id) ? section.slides.length : Math.min(section.slides.length - 1, section.slides.filter(s => progress.visited.includes(s.id)).length), section.slides.length)),
    make('clues', 'Clue Archivist', `Collect all ${clues.length} pieces of evidence.`, progress.collectedClues.length, clues.length),
    make('beyond', 'Beyond the Page', 'Consider the optional reflections.', progress.contextAnswered.length, reflectionScenes.length),
    make('reflection', 'Words to Keep', 'Save your end-of-story interpretation.', Number(progress.reflectionSaved), 1),
  ];
}
