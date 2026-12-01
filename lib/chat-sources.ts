import { lesson, stories } from './lesson';

export type ChatSource = { id: string; kind: 'adaptation' | 'poe' | 'definition'; title: string; text: string; sceneId?: string; chapter?: string };
export const normalizeExcerpt = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Authored, deterministic retrieval. No model-generated excerpts or future material. */
export function sourcesAtScene(sceneId: string): ChatSource[] {
  const boundary = stories.findIndex(s => s.id === sceneId);
  if (boundary < 0) return [];
  const seen = stories.slice(0, boundary + 1);
  const sources: ChatSource[] = seen.flatMap(scene => {
    const chapter = lesson.sections.find(s => s.slides.some(p => p.id === scene.id))!.title;
    const base = { sceneId: scene.id, title: scene.title, chapter };
    return [
      ...(scene.introduction ? [{ ...base, id: `${scene.id}:introduction`, kind: 'adaptation' as const, text: scene.introduction }] : []),
      ...scene.paragraphs.map((text, i): ChatSource => ({ ...base, id: `${scene.id}:adaptation:${i}`, kind: 'adaptation', text })),
      ...[...scene.poe, ...(scene.supplementalPoe ?? [])].map((text, i): ChatSource => ({ ...base, id: `${scene.id}:poe:${i}`, kind: 'poe', text })),
    ];
  });
  const terms = new Set(seen.flatMap(s => s.glosses));
  for (const [term, text] of Object.entries(lesson.glossary)) if (terms.has(term)) sources.push({ id: `glossary:${term}`, kind: 'definition', title: term, text });
  for (const [id, concept] of Object.entries(lesson.concepts)) {
    // General literary terms contain no plot. The tracked Planning definition does.
    if (concept.kind === 'term' || seen.some(s => lesson.items[s.questionId].concept === id)) sources.push({ id: `concept:${id}`, kind: 'definition', title: concept.name, text: concept.definition });
  }
  return sources;
}

export function validSelectedExcerpt(currentId: string, selection: { sceneId: string; text: string }) {
  if (selection.sceneId !== currentId || selection.text.length > 600) return false;
  const text = normalizeExcerpt(selection.text);
  const scene = stories.find(s => s.id === currentId);
  return !!text && !!scene && [scene.introduction ?? '', scene.paragraphs.join(' '), ...scene.poe, ...(scene.supplementalPoe ?? [])].some(p => normalizeExcerpt(p).includes(text));
}
