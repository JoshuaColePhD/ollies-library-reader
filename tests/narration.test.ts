import test from 'node:test';
import assert from 'node:assert/strict';
import { lesson, questionSlides, type Slide } from '../lib/lesson';
import { alignWords, narrationText, sentences, textHash, validTrack, cueAt, listeningPreferences, outsideReadingArea, type NarrationTrack } from '../lib/narration';
import { sceneDirection } from '../content/lessons/cask-of-amontillado/narrator';
import { AudioPlayer } from '../lib/audio-player';
const slides: Slide[] = [...lesson.sections.flatMap(s => s.slides), ...questionSlides];
const first = slides[0];
function fixture(): NarrationTrack { return { slideId: first.id, textHash: textHash(narrationText(first)), canonicalText: narrationText(first), version: 'fixture', src: '/lessons/cask-of-amontillado/narration/fixture.mp3', reviewed: true, duration: Math.max(20, sentences(first).length * 2), cues: sentences(first).map((s, i) => ({ ...s, startTime: i * 2, endTime: i * 2 + 1.8 })) }; }
class FakeAudio extends EventTarget {
  currentTime = 0; playbackRate = 1; paused = true;
  resolve?: () => void;
  async play() { this.paused = false; await new Promise<void>(r => this.resolve = r); }
  pause() { this.paused = true; this.dispatchEvent(new Event('pause')); }
  load() {}
}
test('all 32 tracks use canonical text and exact offsets; only story scenes have authored directions', () => {
  assert.equal(slides.length, 32); assert.equal(Object.keys(sceneDirection).length, 16);
  for (const slide of slides) {
    const text = narrationText(slide);
    const mapped = sentences(slide);
    for (const s of mapped) assert.equal(text.slice(s.start, s.end), s.text);
    assert.equal(mapped.map(s => s.text).join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
    if (slide.type === 'question') assert.equal(text, slide.title);
    else assert.ok(sceneDirection[slide.id]);
  }
});
test('changed text, unreviewed tracks, missing cues, bad offsets, and overlapping times cannot enable read-along', () => {
  const track = fixture(); assert.equal(validTrack(first, track), true);
  assert.equal(validTrack(first), false);
  for (const bad of [{ ...track, reviewed: false }, { ...track, canonicalText: 'stale' }, { ...track, textHash: 'old' }, { ...track, cues: [] }, { ...track, src: 'https://example.com/file.mp3' }, { ...track, cues: track.cues.map(c => ({ ...c, start: 99 })) }, { ...track, cues: track.cues.map(c => ({ ...c, startTime: 0 })) }]) assert.equal(validTrack(first, bad), false);
  assert.equal(cueAt(track, .5)?.id, track.cues[0].id); assert.equal(cueAt(track, 1.9), undefined);
});
test('word alignment accepts punctuation and flags missing, altered, extra, and invalid words', () => {
  let n = 0;
  const words = sentences(first).flatMap(s => s.text.split(/\s+/).filter(Boolean).map(text => ({ text, startSecond: n++, endSecond: n - .05 })));
  assert.deepEqual(alignWords(first, words, n).issues, []);
  assert.ok(alignWords(first, words.slice(1), n).issues.length);
  assert.ok(alignWords(first, [...words, { text: 'spoiler', startSecond: n, endSecond: n + 1 }], n + 1).issues.length);
  assert.ok(alignWords(first, words.map(w => ({ ...w, endSecond: -1 })), n).issues.length);
});
test('spoken favour/favor spelling preserves exact text while changed grammar still fails', () => {
  const scene = lesson.sections[0].slides[2];
  let time = 0;
  const words = narrationText(scene).split(/\s+/).filter(Boolean).map(text => ({ text: text.replace('favor', 'favour'), startSecond: time++, endSecond: time - .05 }));
  assert.deepEqual(alignWords(scene, words, time).issues, []);
  assert.ok(alignWords(scene, words.map(word => ({ ...word, text: word.text.replace('favour', 'favours') })), time).issues.length);
});
test('seek, replay, rates, pause, and the scene end preserve the playback clock without navigation', async () => {
  let audio = new FakeAudio(); const player = new AudioPlayer(() => audio, () => {});
  player.select(fixture()); const play = player.play(); audio.resolve!(); await play;
  player.seek(6); player.speed(1.5); assert.equal(audio.currentTime, 6); assert.equal(audio.playbackRate, 1.5);
  player.pause(); assert.equal(player.state.status, 'paused'); assert.equal(audio.currentTime, 6);
  player.seek(-10); assert.equal(audio.currentTime, 0); player.seek(999); assert.equal(audio.currentTime, fixture().duration);
  audio.dispatchEvent(new Event('ended')); assert.equal(player.state.status, 'ended');
  const replay = player.play(); assert.equal(audio.currentTime, 0); audio.resolve!(); await replay;
  player.stop(); assert.equal(player.state.track, undefined);
});
test('late media events and pending play promises cannot revive an old track or dialog-paused playback', async () => {
  const a = new FakeAudio(), b = new FakeAudio(); let count = 0;
  const player = new AudioPlayer(() => count++ ? b : a, () => {});
  player.select(fixture()); const pending = player.play();
  player.select({ ...fixture(), slideId: 'other' }); a.dispatchEvent(new Event('error')); a.dispatchEvent(new Event('ended')); a.resolve!(); await pending;
  assert.equal(player.state.track?.slideId, 'other'); assert.equal(player.state.status, 'paused');
  const next = player.play(); player.pause(); b.resolve!(); await next; b.dispatchEvent(new Event('playing'));
  assert.equal(player.state.status, 'paused'); assert.equal(b.paused, true);
  b.dispatchEvent(new Event('error')); assert.equal(player.state.status, 'error');
});
test('listening defaults are separate, validated, and follow bounds account for header and dock', () => {
  assert.deepEqual(listeningPreferences(null), { rate: 1, follow: false });
  assert.deepEqual(listeningPreferences({ rate: 99, follow: 'true' }), { rate: 1, follow: false });
  assert.equal(outsideReadingArea({ top: 150, bottom: 200 }, 100, 600), false);
  assert.equal(outsideReadingArea({ top: 110, bottom: 200 }, 100, 600), true);
  assert.equal(outsideReadingArea({ top: 550, bottom: 590 }, 100, 600), true);
});

test('published recording inventory covers the current story and prompts with valid real audio assets', async () => {
  const { readFile } = await import('node:fs/promises');
  const { wavDuration } = await import('../scripts/realtime-narration');
  const manifest = JSON.parse(await readFile('content/lessons/cask-of-amontillado/narration-manifest.json', 'utf8'));
  assert.equal(Object.keys(manifest.tracks).length, slides.length);
  for (const slide of slides) {
    const track = manifest.tracks[slide.id];
    assert.equal(validTrack(slide, track), true, slide.id);
    const audio = await readFile(`public${track.src}`);
    assert.ok(Math.abs(wavDuration(audio) - track.duration) < .01, slide.id);
  }
});
