import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { generateNarration, pcmToWav, wavDuration } from '../scripts/realtime-narration';
import { transcribeNarration } from '../scripts/narration-timing';
import { loadLocalEnv } from '../scripts/load-env';
import { lesson } from '../lib/lesson';
import { narrationText, sentences, textHash, validTrack } from '../lib/narration';
import { narrator, sceneDirection } from '../content/lessons/cask-of-amontillado/narrator';

class FakeSocket extends EventEmitter {
  readyState = 1; sent: Record<string, any>[] = []; closed = false; terminated = false;
  send(data: string, callback?: (error?: Error) => void) { this.sent.push(JSON.parse(data)); callback?.(); }
  close() { this.closed = true; this.emit('close'); }
  terminate() { this.terminated = true; this.emit('close'); }
  event(event: unknown) { this.emit('message', Buffer.from(JSON.stringify(event))); }
}
function recording(overrides: Partial<Parameters<typeof generateNarration>[0]> = {}) {
  const socket = new FakeSocket();
  const promise = generateNarration({ apiKey: 'fake-test-key', model: narrator.model, voice: narrator.voice, text: 'A test passage.', instructions: narrator.shared,
    createSocket: (url, config) => {
      assert.equal(url, 'wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini');
      assert.equal(config.headers?.Authorization, 'Bearer fake-test-key');
      return socket as unknown as ReturnType<NonNullable<Parameters<typeof generateNarration>[0]['createSocket']>>;
    }, ...overrides });
  socket.emit('open');
  return { socket, promise };
}
function ready(socket: FakeSocket) {
  socket.event({ type: 'session.updated', session: { audio: { output: { format: { type: 'audio/pcm', rate: 24000 }, voice: 'cedar' } } } });
  socket.event({ type: 'response.created', response: { id: 'r1' } });
}
const delta = (bytes = Buffer.alloc(48000)) => ({ type: 'response.output_audio.delta', response_id: 'r1', item_id: 'm1', output_index: 0, content_index: 0, delta: bytes.toString('base64') });
const done = (status = 'completed') => ({ type: 'response.done', response: { id: 'r1', status } });

test('Realtime prepares one complete Cedar recording, waits for config, and writes honest PCM duration', async () => {
  const { socket, promise } = recording();
  assert.equal(socket.sent.length, 1);
  assert.equal(socket.sent[0].session.audio.input.turn_detection, null);
  assert.equal(socket.sent[0].session.max_output_tokens, 4096);
  ready(socket);
  assert.equal(socket.sent[1].response.conversation, 'none');
  assert.match(socket.sent[1].response.input[0].content[0].text, /A test passage/);
  socket.event({ ...delta(), response_id: 'unrelated' });
  const pcm = Buffer.alloc(48000, 5);
  socket.event(delta(pcm.subarray(0, 20000))); socket.event(delta(pcm.subarray(20000)));
  socket.event({ type: 'response.output_audio_transcript.done', response_id: 'r1', transcript: 'A test passage.' });
  socket.event({ type: 'response.output_audio.done', response_id: 'r1' });
  socket.event(done());
  const result = await promise;
  assert.equal(result.duration, 1); assert.equal(result.transcript, 'A test passage.');
  assert.equal(result.audio.readUInt32LE(24), 24000); assert.deepEqual(result.audio.subarray(44), pcm);
  assert.equal(socket.closed, true); assert.equal(socket.terminated, false);
  assert.equal(socket.listenerCount('message'), 0);
  socket.event(delta()); assert.equal(result.audio.length, 48044);
});

test('Realtime refuses failures, truncation, missing completion, bad formats and empty or odd audio', async t => {
  for (const status of ['failed', 'incomplete', 'cancelled']) await t.test(status, async () => {
    const { socket, promise } = recording(); ready(socket); socket.event(delta()); socket.event(done(status));
    await assert.rejects(promise, /incomplete/); assert.equal(socket.terminated, true);
  });
  for (const bytes of [Buffer.alloc(0), Buffer.alloc(3)]) await t.test(`invalid bytes ${bytes.length}`, async () => {
    const { socket, promise } = recording(); ready(socket); socket.event(delta(bytes));
    socket.event({ type: 'response.output_audio.done', response_id: 'r1' }); socket.event(done());
    await assert.rejects(promise, /incomplete/);
  });
  const { socket, promise } = recording();
  socket.event({ type: 'session.updated', session: { audio: { output: { format: { type: 'audio/pcmu' }, voice: 'cedar' } } } });
  await assert.rejects(promise, /unexpected narration voice or audio format/); assert.equal(socket.sent.length, 1);
});

test('Realtime cancels, times out, sanitizes provider errors, and closes without automatic retries', async () => {
  const abort = new AbortController(); const a = recording({ signal: abort.signal }); abort.abort();
  await assert.rejects(a.promise, /cancelled/); assert.equal(a.socket.terminated, true);
  const b = recording({ timeoutMs: 5 }); await assert.rejects(b.promise, /timed out/);
  const c = recording(); c.socket.event({ type: 'error', error: { message: 'sensitive-provider-payload' } });
  await assert.rejects(c.promise, e => e instanceof Error && !e.message.includes('sensitive-provider-payload'));
  const d = recording(); ready(d.socket); d.socket.event(delta()); d.socket.emit('close');
  await assert.rejects(d.promise, /before narration completed/);
  for (const r of [a, b, c, d]) assert.ok(r.socket.sent.length <= 2);
});

test('WAV validation rejects incomplete or mismatched cached recordings', () => {
  const audio = pcmToWav(Buffer.alloc(96000)); assert.equal(wavDuration(audio), 2);
  assert.throws(() => pcmToWav(Buffer.alloc(3)));
  assert.throws(() => wavDuration(audio.subarray(0, -1)));
  const bad = Buffer.from(audio); bad.writeUInt32LE(48000, 24); assert.throws(() => wavDuration(bad));
});

test('timing uploads WAV to OpenAI and keeps real words instead of SDK segment fallback', async t => {
  const key = process.env.OPENAI_API_KEY; process.env.OPENAI_API_KEY = 'fake-test-key';
  let withWords = true;
  const mock = t.mock.method(globalThis, 'fetch', async (url: unknown, init?: RequestInit) => {
    assert.equal(String(url), 'https://api.openai.com/v1/audio/transcriptions');
    const body = init!.body as FormData;
    assert.equal(body.get('model'), 'whisper-1'); assert.equal(body.get('response_format'), 'verbose_json');
    assert.deepEqual(body.getAll('timestamp_granularities[]'), ['word']);
    assert.equal((body.get('file') as File).name, 'audio.wav');
    return Response.json({ text: 'Hello there.', language: 'english', duration: 1, segments: [{ id: 0, seek: 0, text: 'wrong segment fallback', start: 0, end: 1, tokens: [], temperature: 0, avg_logprob: 0, compression_ratio: 1, no_speech_prob: 0 }], ...(withWords ? { words: [{ word: 'Hello', start: .5, end: .9 }, { word: 'there', start: 1, end: 1.4 }] } : {}) });
  });
  try {
    const result = await transcribeNarration(pcmToWav(Buffer.alloc(48000)));
    assert.deepEqual(result.segments.map(w => ({ ...w, endSecond: Math.round(w.endSecond * 100) / 100 })), [{ text: 'Hello', startSecond: 0, endSecond: .4 }, { text: 'there', startSecond: .5, endSecond: .9 }]);
    withWords = false; await assert.rejects(transcribeNarration(pcmToWav(Buffer.alloc(48000))), /Word timing failed/);
    assert.equal(mock.mock.callCount(), 2);
  } finally { mock.mock.restore(); if (key === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = key; }
});

test('offline publication rejects unresolved and stale reviews; valid WAVs retain existing manifest compatibility', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'poe-narration-test-'));
  const slide = lesson.sections[0].slides[0];
  const text = narrationText(slide), direction = sceneDirection[slide.id];
  const version = textHash([narrator.revision, narrator.model, narrator.voice, narrator.shared, direction, text].join('\n'));
  const track = { slideId: slide.id, textHash: textHash(text), canonicalText: text, version, src: `/lessons/cask-of-amontillado/narration/${slide.id}-${version}.wav`, duration: 30,
    reviewed: false, cues: sentences(slide).map((s, i) => ({ ...s, startTime: i * 2, endTime: i * 2 + 1 })) };
  const run = (...args: string[]) => spawnSync(process.execPath, ['--import', resolve('node_modules/tsx/dist/loader.mjs'), resolve('scripts/prepare-narration.ts'), ...args], { cwd: directory, encoding: 'utf8', env: { ...process.env, OPENAI_API_KEY: '', TSX_TSCONFIG_PATH: resolve('tsconfig.json') } });
  try {
    await mkdir(join(directory, 'content/lessons/cask-of-amontillado'), { recursive: true }); await mkdir(join(directory, '.narration-review'));
    await writeFile(join(directory, 'content/lessons/cask-of-amontillado/narration-manifest.json'), JSON.stringify({ schema: 1, tracks: {} }));
    const reviewPath = join(directory, '.narration-review', `${slide.id}.json`);
    await writeFile(reviewPath, JSON.stringify({ track, issues: ['Transcript mismatch'] }));
    assert.notEqual(run(`--publish=${slide.id}`).status, 0);
    await writeFile(reviewPath, JSON.stringify({ track: { ...track, version: 'outdated' }, issues: [] }));
    assert.notEqual(run(`--publish=${slide.id}`).status, 0);
    await writeFile(reviewPath, JSON.stringify({ track, issues: [] }));
    await writeFile(join(directory, '.narration-review', `${slide.id}-${version}.wav`), pcmToWav(Buffer.alloc(48000 * 30)));
    assert.notEqual(run(`--publish=${slide.id}`, '--automated').status, 0, 'Missing audio review must block automatic publication');
    const published = run(`--publish=${slide.id}`); assert.equal(published.status, 0, published.stderr);
    const manifest = JSON.parse(await readFile(join(directory, 'content/lessons/cask-of-amontillado/narration-manifest.json'), 'utf8'));
    assert.equal(validTrack(slide, manifest.tracks[slide.id]), true);
    assert.equal(validTrack(slide, { ...manifest.tracks[slide.id], src: '/lessons/cask-of-amontillado/narration/legacy.mp3' }), true);
    assert.equal(wavDuration(await readFile(join(directory, 'public', track.src))), 30);
    const unchanged = run('--dry-run', `--scene=${slide.id}`); assert.equal(unchanged.status, 0, unchanged.stderr); assert.match(unchanged.stdout, /unchanged/);
    assert.notEqual(run('--generate', '--dry-run').status, 0);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('CLI env loading accepts .env, prioritizes .env.local and preserves shell overrides', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'poe-env-test-'));
  const keys = ['POE_TEST_BASE', 'POE_TEST_OVERRIDE', 'POE_TEST_SHELL'];
  try {
    await writeFile(join(directory, '.env'), 'POE_TEST_BASE=base\nPOE_TEST_OVERRIDE=base\nPOE_TEST_SHELL=base\n');
    await writeFile(join(directory, '.env.local'), 'POE_TEST_OVERRIDE=local\nPOE_TEST_SHELL=local\n');
    process.env.POE_TEST_SHELL = 'shell'; loadLocalEnv(directory);
    assert.equal(process.env.POE_TEST_BASE, 'base'); assert.equal(process.env.POE_TEST_OVERRIDE, 'local'); assert.equal(process.env.POE_TEST_SHELL, 'shell');
  } finally { for (const key of keys) delete process.env[key]; await rm(directory, { recursive: true, force: true }); }
});
