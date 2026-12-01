import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewNarration, approvedAudioReview, audioMetrics, parseAudioReview, audioHash } from '../scripts/narration-review';
import { pcmToWav } from '../scripts/realtime-narration';
import { alignWords, sentences } from '../lib/narration';
import { lesson } from '../lib/lesson';
const good = { decision: 'approve', clarity: 4, pacing: 4, tone: 4, pronunciation: 4, verbatim: true, noAddedPerformance: true, preservesAmbiguity: true, notes: 'Clear, measured phrasing.', issues: [] };

test('audio review fails closed on low scores, contradictory decisions, malformed output, and missing evidence', () => {
  assert.ok(approvedAudioReview(parseAudioReview(JSON.stringify(good))));
  for (const bad of [{ ...good, tone: 3 }, { ...good, verbatim: false }, { ...good, issues: ['A missing sentence'] }, { ...good, decision: 'revise' }]) assert.equal(approvedAudioReview(parseAudioReview(JSON.stringify(bad))), false);
  for (const bad of ['{}', 'not json', JSON.stringify({ ...good, clarity: '4' })]) assert.throws(() => parseAudioReview(bad));
});
test('review uploads actual WAV, makes one bounded request, rejects truncation, and sanitizes failure', async t => {
  const audio = pcmToWav(Buffer.alloc(48000)); let calls = 0;
  const mock = t.mock.method(globalThis, 'fetch', async (url: unknown, init?: RequestInit) => {
    calls++; assert.equal(String(url), 'https://api.openai.com/v1/chat/completions');
    const body = JSON.parse(String(init?.body)); assert.equal(body.store, false);
    assert.equal(body.messages[1].content[0].input_audio.data, audio.toString('base64'));
    assert.ok(init?.signal);
    if (calls === 3) throw new Error('sensitive-provider-payload');
    return Response.json({ choices: [{ finish_reason: calls === 2 ? 'length' : 'stop', message: { content: JSON.stringify(good) } }] });
  });
  try {
    const args = { apiKey: 'test-key', audio, text: 'A passage.', direction: 'Warm.' };
    assert.equal((await reviewNarration(args)).decision, 'approve');
    await assert.rejects(reviewNarration(args), /remains staged/);
    await assert.rejects(reviewNarration(args), e => e instanceof Error && !e.message.includes('sensitive'));
    assert.equal(calls, 3);
  } finally { mock.mock.restore(); }
});
test('acoustic diagnostics expose silence, clipping and overall word rate without claiming a human review', () => {
  const silence = pcmToWav(Buffer.alloc(48000)); assert.equal(audioMetrics(silence, 'Two words').rmsDbFS, null);
  const pcm = Buffer.alloc(48000); for (let i = 0; i < pcm.length; i += 2) pcm.writeInt16LE(32767, i);
  const full = pcmToWav(pcm), metrics = audioMetrics(full, 'Two words');
  assert.equal(metrics.clippedSamples, 24000); assert.equal(metrics.wordsPerMinute, 120);
  assert.notEqual(audioHash(full), audioHash(silence));
});
test('point word timestamps are disclosed without invented times; invalid sentence spans still fail', () => {
  const slide = lesson.sections[0].slides[0]; let index = 0;
  const words = sentences(slide).flatMap(s => s.text.split(/\s+/).filter(Boolean).map(text => ({ text, startSecond: index++, endSecond: index - .1 })));
  words[4].endSecond = words[4].startSecond;
  const aligned = alignWords(slide, words, index); assert.deepEqual(aligned.issues, []); assert.ok(aligned.warnings.length);
  const allPoints = words.map(w => ({ ...w, startSecond: 0, endSecond: 0 }));
  assert.ok(alignWords(slide, allPoints, index).issues.includes('Sentence timing needs review'));
});
