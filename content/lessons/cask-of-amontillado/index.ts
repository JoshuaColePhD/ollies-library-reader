import raw from './lesson.json';
import { validateLesson, type LibraryEntry } from '../../schema';

export const LESSON_PATH = '/lessons/cask-of-amontillado';
export const MEDIA_PATH = '/lessons/cask-of-amontillado';
export const illustration = (file: string) => `${MEDIA_PATH}/illustrations/${file}`;
export const lesson = validateLesson(raw);

export const entry: LibraryEntry = {
  id: 'cask-of-amontillado', href: LESSON_PATH, title: lesson.title, original: 'The Cask of Amontillado', author: lesson.author,
  description: 'An illustrated, guided retelling with Poe’s own words alongside. Read or listen, collect evidence, and decide how far to trust the man telling the story.',
  cover: illustration('c1-s2-a-cheerful-encounter-contextual-ink.webp'), coverAlt: 'Montresor and Fortunato meet among torchlit revelers at carnival.',
  chapters: lesson.sections.length, estimatedMinutes: lesson.estimatedMinutes,
};
