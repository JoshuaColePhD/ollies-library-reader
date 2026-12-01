import { lesson, stories } from '@/lib/lesson';
export type ClueDefinition = { id: string; sceneId: string; title: string; phrase: string; interpretation: string };
export const clues: ClueDefinition[] = stories.flatMap(scene => scene.clue ? [{ id: scene.clue.id, sceneId: scene.id, title: scene.clue.title, phrase: scene.clue.text, interpretation: lesson.items[scene.questionId].feedback || '' }] : []);
export type PredictionPhase = 'original' | 'revisit';
export type PredictionDefinition = { id: string; title: string; sceneId: string; revisitSceneId: string; prompt: string; revisitPrompt: string; options: { id: string; label: string }[] };
export const predictions: PredictionDefinition[] = Object.entries(lesson.predictions).map(([id, definition]) => {
 const original = stories.find(scene => scene.prediction?.id === id && scene.prediction.phase === 'initial')!;
 const revisit = stories.find(scene => scene.prediction?.id === id && scene.prediction.phase === 'revisit')!;
 return { id, title: definition.prompt, sceneId: original.id, revisitSceneId: revisit.id, prompt: definition.prompt, revisitPrompt: revisit.prediction!.prompt!, options: definition.options.map((label, index) => ({ id: index === 3 ? 'unsure' : `${id}-${index}`, label })) };
});

export function activityAtScene(sceneId: string) {
  const definition = predictions.find(p => p.sceneId === sceneId || p.revisitSceneId === sceneId);
  if (!definition) return null;
  const phase: PredictionPhase = definition.sceneId === sceneId ? 'original' : 'revisit';
  return { definition, phase, key: `${definition.id}:${phase}` };
}
export const activityKeys = predictions.flatMap(p => [`${p.id}:original`, `${p.id}:revisit`]);
