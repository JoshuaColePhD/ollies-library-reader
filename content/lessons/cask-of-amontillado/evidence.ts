import { lesson, stories } from '@/lib/lesson';
export const source = lesson.poeSource;
export const evidence: Record<string, { quote: string; notice: string; question: string; term: string; definition: string }> = Object.fromEntries(stories.map(scene => {
  const item = lesson.items[scene.questionId]; const concept = lesson.concepts[item.concept];
  return [scene.id, { quote: [...scene.poe, ...(scene.supplementalPoe ?? [])].join(' '), notice: item.feedback || item.explanation || '', question: 'Which words support your reading, and what remains uncertain?', term: concept.name, definition: concept.definition }];
}));
