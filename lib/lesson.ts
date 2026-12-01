import { lesson } from '@/content/lessons/cask-of-amontillado';
import type { StorySlide } from '@/content/schema';
import { itemPrompt } from './items';
export type { Lesson, Section, StorySlide } from '@/content/schema';
export { lesson };

// A question projection is used by narration, the notebook and the tutor.
// The flat item map is the only answer-key source.
export type QuestionSlide = { id: string; type: 'question'; sceneId: string; title: string; options: string[]; correctIndex: number; hint: string; rationale: string; learnMore: string; skill: string };
export type Slide = StorySlide | QuestionSlide;

export const stories = lesson.sections.flatMap(section => section.slides);
export const reflectionScenes = stories.filter(scene => scene.reflection);
export const sectionOf = (sceneId: string) => lesson.sections.find(section => section.slides.some(scene => scene.id === sceneId));

/** The closing chapter's checks are optional and come after the story. */
export function sceneCheckRequired(sceneId: string) {
  const section = sectionOf(sceneId);
  return !!section && !section.reviewAfterStory;
}
export const questionSlides: QuestionSlide[] = stories.map(scene => {
  const item = lesson.items[scene.questionId];
  const options = 'options' in item ? item.options : [];
  return {
    id: scene.questionId, type: 'question', sceneId: scene.id, title: itemPrompt(item),
    options: options.map(o => o.text), correctIndex: options.findIndex(o => o.correct),
    hint: item.hint || 'Reread the supplied Poe line. Separate what it says from what you are inferring, then compare the choices.',
    rationale: item.feedback || item.explanation || '', learnMore: item.term ? lesson.concepts[item.term].definition : '',
    skill: lesson.concepts[item.concept].name,
  };
});
export function sceneQuestion(scene: StorySlide) { return questionSlides.find(q => q.id === scene.questionId)!; }
