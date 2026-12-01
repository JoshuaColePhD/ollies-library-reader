import { sameOrigin } from '@/lib/same-origin';
import { signToken } from '@/lib/signed-token';
import { boundedBody } from '@/lib/request-body';
import { buildTutorContext, parseTutorInput } from '@/lib/tutor';
import { reserveVoiceRequest } from '@/lib/tutor-limit';
import { hangup, voiceConfig, voiceConfigured, VOICE_SECONDS } from '@/lib/voice-server';

export const runtime = 'nodejs';
export const maxDuration = 30;
const headers = { 'Cache-Control': 'no-store' };
export async function GET(request: Request) {
  return Response.json({ available: voiceConfigured(request), duration: VOICE_SECONDS }, { headers });
}
export async function POST(request: Request) {
  const started = Date.now(), requestId = crypto.randomUUID();
  const record = (outcome: string, sceneId?: string) => console.info(JSON.stringify({ event: 'ollie.voice.session', requestId, sceneId, outcome, elapsedMs: Date.now() - started }));
  if (!sameOrigin(request)) return Response.json({ error: 'Open voice from the lesson.' }, { status: 403, headers });
  let body, context;
  try {
    body = await boundedBody(request, 64000);
    if (typeof body.sdp !== 'string' || body.sdp.length > 48000 || !body.sdp.startsWith('v=0')) throw new Error('Invalid voice connection.');
    context = buildTutorContext(parseTutorInput({ ...body, message: 'Discuss this scene with me.' }));
  } catch { return Response.json({ error: 'This scene is not available for voice.' }, { status: 400, headers }); }
  if (!voiceConfigured(request)) { record('not-configured', context.story.id); return Response.json({ error: 'Live voice is not connected yet. You can keep talking with Ollie in text.' }, { status: 503, headers }); }
  if (!await reserveVoiceRequest(request)) { record('limit', context.story.id); return Response.json({ error: 'Voice is resting for now. Text and authored help are still available.' }, { status: 429, headers }); }
  let callId = '';
  try {
    const form = new FormData(); form.set('sdp', body.sdp); form.set('session', JSON.stringify(voiceConfig(context)));
    // Keep the exchange alive long enough to hang up a call if the browser leaves.
    const response = await fetch('https://api.openai.com/v1/realtime/calls', { method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: form, signal: AbortSignal.timeout(20000), cache: 'no-store' });
    if (!response.ok) throw new Error('Voice unavailable');
    callId = response.headers.get('location')?.split('/').pop() || '';
    if (!/^[a-zA-Z0-9_-]{1,160}$/.test(callId)) throw new Error('Missing voice call');
    const sdp = await response.text();
    if (!sdp.startsWith('v=0')) throw new Error('Invalid voice answer');
    if (request.signal.aborted) { await hangup(callId); return new Response(null, { status: 499 }); }
    const lease = await signToken({ scope: 'voice', callId, exp: Date.now() + 600000 }, process.env.VOICE_SESSION_SECRET!);
    record('connected', context.story.id);
    return Response.json({ sdp, lease, duration: VOICE_SECONDS, checkpointAttempted: context.attempted }, { headers });
  } catch {
    if (callId) await hangup(callId);
    record('unavailable', context.story.id);
    return Response.json({ error: 'Could not connect to voice. Please continue in text or try again.' }, { status: 502, headers });
  }
}
