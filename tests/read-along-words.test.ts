import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { lesson, type StorySlide } from '../lib/lesson';
import { alignWordCues, narrationText, spokenFragments, validWordCues, wordAt, type NarrationTrack } from '../lib/narration';

const scene = { ...lesson.sections[0].slides[0], title: 'The vow', introduction: undefined, paragraphs: ["Don't trust a smile."], poe: [], supplementalPoe: [] } as StorySlide;
const measured = ['The', 'vow', "Don't", 'trust', 'a', 'smile'].map((text, i) => ({ text, startSecond: i, endSecond: i + .7 }));
const track = (words = alignWordCues(scene, measured, 7)) => ({ slideId: scene.id, canonicalText: narrationText(scene), duration: 7, words } as NarrationTrack);

test('word cues map exact canonical offsets including apostrophes and preserve punctuation', () => {
  const t = track(); assert.equal(validWordCues(t), true);
  for (const cue of t.words!) assert.equal(t.canonicalText.slice(cue.start, cue.end), cue.text);
  assert.equal(wordAt(t, 2.1)?.text, "Don't");
  assert.equal(wordAt(t, 2.9), undefined);
  const text = scene.paragraphs[0], offset = narrationText(scene).indexOf(text);
  assert.equal(spokenFragments(text, offset, t.words!).map(f => f.text).join(''), text);
  assert.equal(spokenFragments('trust', offset + 6, t.words!).find(f => f.id)?.text, 'trust');
});
test('point timestamps produce gaps, while altered and overlapping transcripts cannot produce word cues', () => {
  const point = measured.map((word, i) => i === 3 ? { ...word, endSecond: word.startSecond } : word);
  const cues = alignWordCues(scene, point, 7);
  assert.equal(cues.length, 5); assert.equal(wordAt(track(cues), 3.1), undefined);
  assert.deepEqual(alignWordCues(scene, measured.map((w, i) => i === 3 ? { ...w, text: 'invented' } : w), 7), []);
  assert.deepEqual(alignWordCues(scene, measured.map(w => ({ ...w, startSecond: 0 })), 7), []);
  const malformed = track(); malformed.words![0].end = 99;
  assert.equal(validWordCues(malformed), false);
});
test('a measured multiword interval remains one phrase, never fabricated individual timing', () => {
  const combined = [{ text: 'The vow', startSecond: 0, endSecond: 1.7 }, ...measured.slice(2)];
  const cues = alignWordCues(scene, combined, 7);
  assert.equal(cues[0].text, 'The vow'); assert.equal(cues[0].endTime, 1.7);
  assert.equal(validWordCues(track(cues)), true);
});
test('all published tracks have valid optional word timings contained in their sentence intervals', async () => {
  const manifest = JSON.parse(await readFile('content/lessons/cask-of-amontillado/narration-manifest.json', 'utf8'));
  for (const t of Object.values(manifest.tracks) as NarrationTrack[]) {
    assert.equal(validWordCues(t), true, t.slideId);
    for (const word of t.words!) assert.ok(t.cues.some(c => word.start >= c.start && word.end <= c.end && word.startTime >= c.startTime && word.endTime <= c.endTime), `${t.slideId}: ${word.text}`);
  }
});
