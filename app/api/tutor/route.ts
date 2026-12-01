import { buildTutorContext, parseTutorInput } from '@/lib/tutor';
import { reserveTutorRequest } from '@/lib/tutor-limit';
import { boundedBody } from '@/lib/request-body';
import { sameOrigin } from '@/lib/same-origin';
import { tutorConfigured } from '@/lib/openai-tutor';
import { authoredReply, checkedReply, fallbackReply, logChatTrace, newChatTrace, type ChatReply } from '@/lib/chat-reply';

export const runtime = 'nodejs';
export const maxDuration = 30;
const headers = { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const line = (value: unknown) => JSON.stringify(value) + '\n';

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: 'This chat is available from the lesson.' }, { status: 403 });
  let context;
  try { context = buildTutorContext(parseTutorInput(await boundedBody(request))); }
  catch (error) { return Response.json({ error: error instanceof Error && !(error instanceof SyntaxError) ? error.message : 'Invalid request.' }, { status: 400 }); }
  const trace = newChatTrace(context.story.id), started = Date.now();
  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal, AbortSignal.timeout(22000)]);
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: unknown) => { if (!abort.signal.aborted && !request.signal.aborted) controller.enqueue(encoder.encode(line(event))); };
      try {
        let reply: ChatReply;
        const authored = authoredReply(context);
        if (authored) reply = authored;
        else if (!tutorConfigured()) reply = fallbackReply(context, 'not-configured');
        else if (!(await reserveTutorRequest(request))) reply = fallbackReply(context, 'limit');
        else reply = await checkedReply(context, signal, trace);
        if (request.signal.aborted || abort.signal.aborted) return;
        trace.outcome = reply.reason; trace.kind = reply.kind; trace.sourceIds = reply.sources.map(s => s.id);
        send({ type: 'mode', mode: reply.mode, reason: reply.reason });
        send({ type: 'evidence', sources: reply.sources });
        send({ type: 'replace', text: reply.text });
      } catch {
        trace.outcome = request.signal.aborted || abort.signal.aborted ? 'cancelled' : 'unavailable';
        if (trace.outcome !== 'cancelled') {
          const fallback = fallbackReply(context, 'unavailable');
          send({ type: 'mode', mode: fallback.mode, reason: fallback.reason });
          send({ type: 'evidence', sources: fallback.sources });
          send({ type: 'replace', text: fallback.text });
        }
      } finally {
        if (request.signal.aborted || abort.signal.aborted) trace.outcome = 'cancelled';
        trace.elapsedMs = Date.now() - started; logChatTrace(trace);
        if (!abort.signal.aborted) { send({ type: 'done' }); controller.close(); }
      }
    },
    cancel() { abort.abort(); },
  });
  return new Response(stream, { headers: { ...headers, 'X-Request-Id': trace.requestId } });
}
