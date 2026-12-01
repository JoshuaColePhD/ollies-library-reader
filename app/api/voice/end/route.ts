import { sameOrigin } from '@/lib/same-origin';
import { verifyToken } from '@/lib/signed-token';
import { boundedBody } from '@/lib/request-body';
import { hangup } from '@/lib/voice-server';
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  if (!process.env.VOICE_SESSION_SECRET) return new Response(null, { status: 503 });
  let value;
  try { const body = await boundedBody(request, 4096); value = typeof body.lease === 'string' && await verifyToken(body.lease, 'voice', process.env.VOICE_SESSION_SECRET); } catch { /* Invalid lease. */ }
  if (!value || typeof value.callId !== 'string' || !/^[a-zA-Z0-9_-]{1,160}$/.test(value.callId)) return new Response(null, { status: 400 });
  return new Response(null, { status: await hangup(value.callId) ? 204 : 502 });
}
