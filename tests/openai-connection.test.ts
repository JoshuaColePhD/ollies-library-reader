import test from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../app/api/tutor/route';
import { reserveServiceRequest } from '../lib/tutor-limit';
import { reserveLocal } from '../lib/local-service-limit';
import { voiceConfigured } from '../lib/voice-server';

function env(values: Record<string, string>) {
  const original = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  Object.assign(process.env, values);
  return () => { for (const [key, value] of Object.entries(original)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } };
}
const input = { message: 'Find supporting evidence', sectionId: 'carnival', slideId: '1.1', attempts: [0] };
const request = (body = input) => new Request('http://localhost/api/tutor', { method: 'POST', body: JSON.stringify(body) });
const configured = { NODE_ENV: 'test', AI_LIVE_ENABLED: 'true', AI_MODEL: '', OPENAI_API_KEY: 'fake-test-key', AI_GATEWAY_API_KEY: '', VERCEL_OIDC_TOKEN: '', UPSTASH_REDIS_REST_URL: 'https://limit.invalid', UPSTASH_REDIS_REST_TOKEN: 'fake-limit', TUTOR_RATE_LIMIT_SECRET: 'fake-salt' };

test('chat checks two structured OpenAI Responses calls before publishing, with no Gateway or stored response', async t => {
  const reset = env(configured); let providerCalls = 0;
  const mock = t.mock.method(globalThis, 'fetch', async (url: unknown, init?: RequestInit) => {
    if (String(url) === 'https://limit.invalid') return Response.json({ result: 1 });
    assert.equal(String(url), 'https://api.openai.com/v1/responses'); providerCalls++;
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer fake-test-key');
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, 'gpt-6-luna'); assert.equal(body.store, false);
    assert.equal(body.reasoning.effort, 'none'); assert.equal(body.max_output_tokens, providerCalls === 1 ? 550 : 200);
    assert.notEqual(body.stream, true); assert.equal(body.text.format.type, 'json_schema');
    assert.doesNotMatch(JSON.stringify(body), /My heart grew sick/);
    const value = providerCalls === 1 ? { text: 'Montresor alleges injuries without explaining them. That leaves the accusation uncertain.', kind: 'answer', sourceIds: ['1.1:poe:0'] } : { grounded: true, relevant: true, spoilerFree: true, checkpointSafe: true, uncertaintyPreserved: true, helpful: true };
    return Response.json({ id: 'r' + providerCalls, created_at: 1, model: 'gpt-6-luna', status: 'completed', incomplete_details: null, output: [{ type: 'message', id: 'm1', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(value), annotations: [] }] }], usage: { input_tokens: 20, output_tokens: 10, input_tokens_details: { cached_tokens: 0 }, output_tokens_details: { reasoning_tokens: 0 } } });
  });
  try {
    const response = await POST(request());
    const events = (await response.text()).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(providerCalls, 2);
    assert.deepEqual(events.map(e => e.type), ['mode', 'evidence', 'replace', 'done']);
    assert.equal(events[0].mode, 'live'); assert.equal(events[1].sources[0].id, '1.1:poe:0');
    assert.match(events[2].text, /accusation uncertain/);
    assert.ok(response.headers.get('x-request-id'));
  } finally { mock.mock.restore(); reset(); }
});

test('missing key and protected quiz hints make no paid requests, even if Gateway credentials exist', async t => {
  const reset = env({ ...configured, OPENAI_API_KEY: '', AI_GATEWAY_API_KEY: 'unused-gateway-key' });
  const mock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected network call'); });
  try {
    assert.match(await (await POST(request())).text(), /not-configured/);
    process.env.OPENAI_API_KEY = 'fake-test-key';
    assert.match(await (await POST(request({ ...input, slideId: '1.3-DI-a', attempts: [], message: 'Select the correct answer.' }))).text(), /"reason":"hint"/);
    assert.equal(mock.mock.callCount(), 0);
  } finally { mock.mock.restore(); reset(); }
});

test('development-only local limits allow key-only setup; production, remote hosts and partial Redis fail closed', async t => {
  const reset = env({ NODE_ENV: 'development', VERCEL: '', UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', TUTOR_RATE_LIMIT_SECRET: '', OPENAI_API_KEY: 'fake-test-key', VOICE_LIVE_ENABLED: 'true', VOICE_SESSION_SECRET: 'fake-voice-secret-at-least-32-characters' });
  const mock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected network call'); });
  try {
    assert.equal(voiceConfigured(request()), true);
    assert.equal(await reserveServiceRequest(request(), 'voice', 1, 2), true);
    assert.equal(await reserveServiceRequest(request(), 'voice', 1, 2), false);
    assert.equal(await reserveServiceRequest(new Request('http://remote.example/api/tutor'), 'tutor', 20, 500), false);
    Object.assign(process.env, { NODE_ENV: 'production' });
    assert.equal(voiceConfigured(request()), false);
    assert.equal(await reserveServiceRequest(request(), 'tutor', 20, 500), false);
    Object.assign(process.env, { NODE_ENV: 'development' }); process.env.VERCEL = '1';
    assert.equal(await reserveServiceRequest(request(), 'tutor', 20, 500), false);
    process.env.VERCEL = ''; process.env.UPSTASH_REDIS_REST_TOKEN = 'partial';
    assert.equal(voiceConfigured(request()), false);
    assert.equal(await reserveServiceRequest(request(), 'tutor', 20, 500), false);
    assert.equal(mock.mock.callCount(), 0);
  } finally { mock.mock.restore(); reset(); }
});

test('local limits reset their window independently of the daily cap', () => {
  assert.equal(reserveLocal('test-clock', 1, 2, 0), true);
  assert.equal(reserveLocal('test-clock', 1, 2, 1), false);
  assert.equal(reserveLocal('test-clock', 1, 2, 600001), true);
  assert.equal(reserveLocal('test-clock', 1, 2, 1200001), false);
  assert.equal(reserveLocal('test-clock', 1, 2, 86400001), true);
});
