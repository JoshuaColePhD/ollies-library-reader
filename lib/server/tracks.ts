import manifest from '@/content/lessons/cask-of-amontillado/narration-manifest.json';
import { sceneQuestion, type Section } from '../lesson';
import { validTrack, validWordCues, type NarrationManifest, type PlayableTrack } from '../narration';

/** Checked recordings for one chapter. Anything stale is left out, never guessed. */
export function chapterTracks(section: Section): Record<string, PlayableTrack> {
  const { tracks } = manifest as unknown as NarrationManifest;
  return Object.fromEntries(section.slides.flatMap(scene => [scene, sceneQuestion(scene)]).flatMap(slide => {
    const track = tracks[slide.id];
    if (!validTrack(slide, track)) return [];
    return [[slide.id, { slideId: track.slideId, src: track.src, duration: track.duration, words: validWordCues(track) ? track.words : undefined }]];
  }));
}
