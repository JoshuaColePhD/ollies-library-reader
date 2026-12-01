import test from 'node:test';
import assert from 'node:assert/strict';
import { reduceTranscript } from '../lib/voice-events';
import { buildTutorContext, parseTutorInput } from '../lib/tutor';
import { voiceConfig } from '../lib/voice-server';
import { signToken, verifyToken } from '../lib/signed-token';
import { POST as start, GET as availability } from '../app/api/voice/session/route';
import { POST as end } from '../app/api/voice/end/route';

function env(values: Record<string, string>) {
  const old = Object.fromEntries(Object.keys(values).map(k => [k, process.env[k]])); Object.assign(process.env, values);
  return () => { for (const [k, v] of Object.entries(old)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } };
}
const req = (body: unknown, path = 'session') => new Request(`http://localhost/api/voice/${path}`, { method: 'POST', body: JSON.stringify(body), headers: { origin: 'http://localhost' } });
const input = { sectionId: 'carnival', slideId: '1.1', attempts: [0], sdp: 'v=0\r\nmock-offer' };
const config = { VOICE_LIVE_ENABLED: 'true', OPENAI_API_KEY: 'mock-only', VOICE_SESSION_SECRET: 'voice-test-secret-not-a-real-key-123456789', UPSTASH_REDIS_REST_URL: 'https://limiter.invalid', UPSTASH_REDIS_REST_TOKEN: 'mock-only', TUTOR_RATE_LIMIT_SECRET: 'mock-only' };

test('transcripts preserve conversational order across delayed transcription and interruption', () => {
  let lines = reduceTranscript([], { type: 'response.output_audio_transcript.delta', item_id: 'a', delta: 'A detail ' });
  lines = reduceTranscript(lines, { type: 'conversation.item.created', previous_item_id: 'u', item: { id: 'a', role: 'assistant' } });
  lines = reduceTranscript(lines, { type: 'conversation.item.input_audio_transcription.completed', item_id: 'u', transcript: 'Help me.' });
  assert.deepEqual(lines.map(l => l.id), ['u', 'a']);
  lines = reduceTranscript(lines, { type: 'conversation.item.truncated', item_id: 'a' });
  lines = reduceTranscript(lines, { type: 'response.output_audio_transcript.done', item_id: 'a', transcript: 'A detail you never heard.' });
  assert.equal(lines[1].text, ''); assert.equal(lines[1].interrupted, true);
});
test('duplicate final events do not append transcript text twice', () => {
  const event = { type: 'conversation.item.input_audio_transcription.completed', item_id: 'u', transcript: 'The smile.' };
  const lines = reduceTranscript([], event); assert.deepEqual(reduceTranscript(lines, event), lines);
});
test('voice shares lesson boundaries and never includes future passages', () => {
  const c = voiceConfig(buildTutorContext(parseTutorInput({ ...input, message: 'hello' })));
  assert.equal(c.audio.input.turn_detection.eagerness, 'low');
  assert.equal(c.audio.input.turn_detection.create_response, false);
  assert.equal(c.audio.input.turn_detection.interrupt_response, true);
  assert.match(c.instructions, /Ollie/); assert.match(c.instructions, /Never reveal any later event/);
  assert.doesNotMatch(c.instructions, /My heart grew sick/);
  assert.doesNotMatch(c.instructions, /sickened heart/);
  const ending = voiceConfig(buildTutorContext(parseTutorInput({ ...input, sectionId: 'wall', slideId: '4.4', message: 'Does his sickened heart prove guilt?' })));
  assert.match(ending.instructions, /explicitly attribute the dampness explanation to Montresor/);
});
test('signed sessions reject tampering, expiry, and a token from another scope', async () => {
  const key = 'test-key'; const valid = await signToken({ scope: 'lease', exp: Date.now() + 10000 }, key);
  assert.ok(await verifyToken(valid, 'lease', key));
  assert.equal(await verifyToken(valid + 'x', 'lease', key), null);
  assert.equal(await verifyToken(valid, 'voice', key), null);
  assert.equal(await verifyToken(await signToken({ scope: 'lease', exp: 1 }, key), 'lease', key), null);
});
test('disabled voice never calls a provider, including before a checkpoint', async t => {
  const reset = env({ ...config, VOICE_LIVE_ENABLED: 'false' });
  const mock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected provider call'); });
  try {
    assert.equal((await availability(new Request('http://localhost'))).status, 200);
    assert.equal((await start(req(input))).status, 503);
    assert.equal((await start(req({ ...input, slideId: '1.3-DI-a', attempts: [] }))).status, 503);
    assert.equal(mock.mock.callCount(), 0);
  } finally { mock.mock.restore(); reset(); }
});
test('voice create/end exchange uses a signed lease, server-only config, and shared limits', async t => {
  const reset = env(config); let calls = 0, ended = 0;
  const mock = t.mock.method(globalThis, 'fetch', async (url: unknown, init?: RequestInit) => {
    if (String(url).includes('limiter.invalid')) return Response.json({ result: 1 });
    if (String(url).endsWith('/hangup')) { ended++; return new Response(null, { status: 200 }); }
    calls++;
    const form = init!.body as FormData;
    const session = JSON.parse(String(form.get('session')));
    assert.equal(session.model, 'gpt-realtime-2.1-mini'); assert.equal(session.audio.output.voice, 'cedar'); assert.match(session.instructions, /Ollie/);
    return new Response('v=0\r\nmock-answer', { headers: { location: '/v1/realtime/calls/rtc_mock' } });
  });
  try {
    const r = await start(req({ ...input, attempts: [] })); assert.equal(r.status, 200);
    const data = await r.json(); assert.ok(data.lease); assert.equal(data.duration, 180); assert.equal(data.apiKey, undefined);
    assert.equal((await end(req({ callId: 'rtc_mock' }, 'end'))).status, 400);
    assert.equal((await end(req({ lease: data.lease }, 'end'))).status, 204);
    assert.equal(calls, 1); assert.equal(ended, 1);
  } finally { mock.mock.restore(); reset(); }
});
test('voice service failures and limits produce recoverable responses without leaking provider bodies', async t => {
  const reset = env(config); let limit = false;
  const mock = t.mock.method(globalThis, 'fetch', async (url: unknown) => String(url).includes('limiter.invalid') ? Response.json({ result: limit ? 0 : 1 }) : new Response('secret provider details', { status: 500 }));
  try {
    const r = await start(req(input)); assert.equal(r.status, 502); assert.doesNotMatch(await r.text(), /secret provider/);
    limit = true; assert.equal((await start(req(input))).status, 429);
  } finally { mock.mock.restore(); reset(); }
});
