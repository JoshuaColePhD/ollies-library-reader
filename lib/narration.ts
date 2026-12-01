import type { Slide } from './lesson';

export type Sentence = { id: string; paragraph: number; start: number; end: number; text: string };
export type Cue = Sentence & { startTime: number; endTime: number };
export type WordCue = { id: string; start: number; end: number; text: string; startTime: number; endTime: number };
export type NarrationTrack = { slideId: string; textHash: string; canonicalText: string; version: string; src: string; duration: number; cues: Cue[]; words?: WordCue[]; reviewed: boolean; reviewMethod?: 'automated-audio' | 'human-listening' };
/** The part of a checked track the browser needs. */
export type PlayableTrack = Pick<NarrationTrack, 'slideId' | 'src' | 'duration' | 'words'>;
export type NarrationManifest = { schema: 1; tracks: Record<string, NarrationTrack> };
export const listeningKey = 'ollies-library:listening:v1';
export const speeds = [0.8, 1, 1.2, 1.25, 1.5, 2];
export function nextPlaybackSpeed(rate: number) {
  const cycle = [1, 1.25, 1.5, 2, .8];
  return rate === 1.2 ? 1.25 : cycle[(cycle.indexOf(rate) + 1) % cycle.length];
}
export function narrationBlocks(slide: Slide) { return slide.type === 'story' ? [...(slide.introduction ? [slide.introduction] : []), ...slide.paragraphs, ...slide.poe, ...(slide.supplementalPoe || [])] : []; }
export function narrationText(slide: Slide) { return slide.type === 'story' ? `${slide.title}.\n\n${narrationBlocks(slide).join('\n\n')}` : slide.title; }
// Stable file fingerprint; exact canonical-text equality also guards hash collisions.
export function textHash(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}
const sentenceCache = new WeakMap<Slide, Sentence[]>();
export function sentences(slide: Slide): Sentence[] {
  const cached = sentenceCache.get(slide);
  if (cached) return cached;
  const blocks = slide.type === 'story' ? [`${slide.title}.`, ...narrationBlocks(slide)] : [slide.title];
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  let offset = 0;
  const result = blocks.flatMap((block, paragraph) => {
    // Introduction has its own address; existing story/quotation block indexes
    // remain stable in both reader views and sentence replay.
    const blockIndex = slide.type === 'story' && slide.introduction
      ? paragraph === 0 ? -1 : paragraph === 1 ? -2 : paragraph - 2
      : paragraph - 1;
    const result = Array.from(segmenter.segment(block), ({ segment, index }, i) => ({ id: `${slide.id}-${paragraph}-${i}`, paragraph: blockIndex, start: offset + index, end: offset + index + segment.length, text: segment }));
    offset += block.length + 2;
    return result;
  });
  sentenceCache.set(slide, result);
  return result;
}
export function validTrack(slide: Slide, track?: NarrationTrack): track is NarrationTrack {
  if (!track || !track.reviewed || track.slideId !== slide.id || track.canonicalText !== narrationText(slide) || track.textHash !== textHash(narrationText(slide)) || !/^\/lessons\/[\w-]+\/narration\/[\w.-]+\.(?:mp3|wav)$/.test(track.src) || !Number.isFinite(track.duration) || track.duration <= 0) return false;
  const expected = sentences(slide);
  return track.cues.length === expected.length && track.cues.every((cue, i) => {
    const sentence = expected[i];
    return cue.id === sentence.id && cue.text === sentence.text && cue.start === sentence.start && cue.end === sentence.end && cue.paragraph === sentence.paragraph && Number.isFinite(cue.startTime) && Number.isFinite(cue.endTime) && cue.startTime >= 0 && cue.endTime > cue.startTime && cue.endTime <= track.duration + .05 && (!i || cue.startTime >= track.cues[i - 1].endTime);
  });
}
export function cueAt(track: NarrationTrack | undefined, time: number) { return track?.cues.find(cue => time >= cue.startTime && time < cue.endTime); }
export function wordAt(track: Pick<NarrationTrack, 'words'> | undefined, time: number) { return track?.words?.find(word => time >= word.startTime && time < word.endTime); }
export function listeningPreferences(value: unknown) {
  const v = value as { rate?: number; follow?: boolean } | null;
  return { rate: v?.rate && speeds.includes(v.rate) ? v.rate : 1, follow: v?.follow === true };
}
export function outsideReadingArea(rect: { top: number; bottom: number }, header: number, dock: number) { return rect.top < header + 20 || rect.bottom > dock - 20; }
// Speech has no spelling: these narrow equivalences preserve the spoken text.
// Do not extend this to synonyms, grammatical changes, or missing words.
const spokenSpelling: Record<string, string> = { '50': 'fifty', insure: 'ensure', imbedded: 'embedded', mould: 'mold', favour: 'favor', wont: 'want' };
const words = (text: string) => (text.toLowerCase().normalize('NFKD').replace(/[’']/g, '').match(/[\p{L}\p{N}]+/gu) ?? []).map(word => spokenSpelling[word] ?? word);
export type TimedWord = { text: string; startSecond: number; endSecond: number };
/** Use measured word intervals only. Point timestamps remain silent gaps, never guessed durations. */
export function alignWordCues(slide: Slide, timestamps: TimedWord[], duration: number): WordCue[] {
  if (alignWords(slide, timestamps, duration).issues.length) return [];
  const canonical = Array.from(narrationText(slide).matchAll(/[\p{L}\p{N}]+(?:[’'][\p{L}\p{N}]+)*/gu));
  const timed = timestamps.flatMap(w => words(w.text).map(text => ({ ...w, text })));
  if (canonical.length !== timed.length || canonical.some((match, i) => words(match[0])[0] !== timed[i].text)) return [];
  // If a timestamp covers several tokens, preserve that measured phrase as one cue.
  const cues: WordCue[] = [];
  canonical.forEach((match, i) => {
    const time = timed[i];
    if (time.endSecond <= time.startSecond) return;
    const previous = cues.at(-1);
    if (previous && previous.startTime === time.startSecond && previous.endTime === time.endSecond) {
      previous.end = match.index! + match[0].length;
      previous.text = narrationText(slide).slice(previous.start, previous.end);
    } else cues.push({ id: `${slide.id}-word-${match.index}`, start: match.index!, end: match.index! + match[0].length, text: match[0], startTime: time.startSecond, endTime: time.endSecond });
  });
  return cues;
}
export function validWordCues(track: NarrationTrack) {
  return !!track.words?.length && track.words.every((word, i) => word.id === `${track.slideId}-word-${word.start}` && word.text === track.canonicalText.slice(word.start, word.end) && word.end > word.start && word.start >= 0 && word.end <= track.canonicalText.length && Number.isFinite(word.startTime) && Number.isFinite(word.endTime) && word.startTime >= 0 && word.endTime > word.startTime && word.endTime <= track.duration + .05 && (!i || (word.start >= track.words![i - 1].end && word.startTime >= track.words![i - 1].endTime)));
}
export function spokenFragments(text: string, offset: number, cues: WordCue[]) {
  const result: { text: string; id?: string }[] = [];
  let cursor = 0;
  for (const cue of cues) {
    const start = cue.start - offset, end = cue.end - offset;
    if (start < cursor || end > text.length) continue;
    if (start > cursor) result.push({ text: text.slice(cursor, start) });
    result.push({ text: text.slice(start, end), id: cue.id }); cursor = end;
  }
  if (cursor < text.length) result.push({ text: text.slice(cursor) });
  return result;
}
export function alignWords(slide: Slide, timestamps: TimedWord[], duration: number): { cues: Cue[]; issues: string[]; warnings: string[] } {
  const tokens = timestamps.flatMap(w => words(w.text).map(text => ({ ...w, text })));
  const expected = sentences(slide);
  const issues: string[] = [], warnings: string[] = [];
  let index = 0;
  const cues = expected.map(sentence => {
    const canonical = words(sentence.text);
    const matched = tokens.slice(index, index + canonical.length);
    if (canonical.join(' ') !== matched.map(w => w.text).join(' ')) issues.push(`Transcript mismatch at ${sentence.id}`);
    // An interior point timestamp does not affect the sentence's real endpoints.
    // Word highlighting skips that interval instead of inventing a duration.
    if (matched.some(w => w.endSecond === w.startSecond)) warnings.push(`Point word timestamp within ${sentence.id}; sentence endpoints retained`);
    index += canonical.length;
    return { ...sentence, startTime: matched[0]?.startSecond ?? -1, endTime: matched.at(-1)?.endSecond ?? -1 };
  });
  if (tokens.length !== index) issues.push('Unexpected or missing transcript words');
  if (timestamps.some((w, i) => !Number.isFinite(w.startSecond) || !Number.isFinite(w.endSecond) || w.startSecond < 0 || w.endSecond < w.startSecond || w.endSecond > duration + .05 || (i > 0 && w.startSecond < timestamps[i - 1].endSecond))) issues.push('Invalid or overlapping word timestamps');
  if (!Number.isFinite(duration) || duration <= 0 || cues.some((c, i) => c.endTime <= c.startTime || (i > 0 && c.startTime < cues[i - 1].endTime))) issues.push('Sentence timing needs review');
  return { cues, issues: [...new Set(issues)], warnings: [...new Set(warnings)] };
}
