'use client';
import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Send, Square, X } from 'lucide-react';
import { applyChatEvent, type ChatMessage } from '@/lib/chat-client';
import { normalizeExcerpt } from '@/lib/chat-sources';
import { coachingFromProgress, type CoachingIntent, type PassageReference } from '@/lib/coaching';
import { requestsProtectedAnswer, ANSWER_REDIRECT } from '@/lib/answer-boundary';
import { sectionOf, stories } from '@/lib/lesson';
import { fallbackAcknowledgement, readingStep } from '@/lib/tutor-guidance';
import { voicePresentation } from '@/lib/voice-presentation';
import { Ollie } from '../Ollie';
import { useLesson, type OllieRequest } from './LessonProvider';
import { useVoice } from './useVoice';

const prompts: { label: string; text: string; intent: CoachingIntent }[] = [
  { label: 'Explain this passage', text: 'Can you explain this passage?', intent: 'explain' },
  { label: 'What should I notice?', text: 'Which detail in this scene should I notice?', intent: 'evidence' },
  { label: 'Challenge my reading', text: 'Can you challenge my reading of this scene?', intent: 'challenge' },
];

export function OlliePanel() {
  const { ollie } = useLesson();
  return ollie ? <Panel request={ollie} key={`${ollie.sceneId}:${ollie.practice?.activityId ?? ''}`} /> : null;
}

// Conversations last for the visit and are kept apart by scene.
const threads = new Map<string, ChatMessage[]>();
let nextId = 0;

function Panel({ request }: { request: OllieRequest }) {
  const { progress, closeOllie } = useLesson();
  const scene = stories.find(s => s.id === request.sceneId)!;
  const section = sectionOf(scene.id)!;
  const thread = `${scene.id}:${request.practice?.activityId ?? ''}`;
  const [messages, setMessages] = useState<ChatMessage[]>(() => threads.get(thread) ?? []);
  const [draft, setDraft] = useState(request.message ?? '');
  const [busy, setBusy] = useState(false);
  const [selection, setSelection] = useState<PassageReference>();
  const controller = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const voice = useVoice(thread);
  const face = voicePresentation(voice.status, voice.muted, voice.available);

  useEffect(() => { threads.set(thread, messages); if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [thread, messages, voice.transcript]);
  useEffect(() => { if (request.message) setDraft(request.message); input.current?.focus({ preventScroll: true }); }, [request]);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') closeOllie(); };
    // Highlighting words in the open scene offers them to Ollie as context.
    const select = () => {
      const current = window.getSelection();
      const node = current?.anchorNode;
      const passage = (node instanceof Element ? node : node?.parentElement)?.closest<HTMLElement>('[data-passage]');
      const text = normalizeExcerpt(current?.toString() ?? '');
      if (passage?.dataset.passage === scene.id && text.length > 2 && text.length <= 600) setSelection({ sceneId: scene.id, text });
    };
    select();
    document.addEventListener('keydown', key); document.addEventListener('selectionchange', select);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('selectionchange', select); };
  }, [scene.id, closeOllie]);

  const confusion = messages.filter(m => m.feedback === 'confused').length;
  const payload = (support = confusion) => ({
    sectionId: section.id, slideId: scene.id, attempts: progress.attempts[scene.questionId] ?? [],
    ...coachingFromProgress(progress, scene.id), selectedPassage: selection, practice: request.practice,
    supportLevel: Math.min(2, support), hintLevel: Math.min(2, messages.filter(m => m.role === 'user').length),
    history: messages.filter(m => m.text).slice(-4).map(({ role, text }) => ({ role, text: text.slice(0, 1200), sceneId: scene.id })),
  });
  const offline = (message: string) => requestsProtectedAnswer(message, !!progress.attempts[scene.questionId]?.length) ? ANSWER_REDIRECT
    : `I can’t reach live chat right now, but here’s a useful starting point. ${fallbackAcknowledgement(message)} ${scene.takeaways[0]} ${readingStep(scene.skill, scene.id)}`.replace(/\s+/g, ' ');

  async function send(raw: string, intent?: CoachingIntent, support = confusion) {
    const text = raw.trim();
    if (!text || controller.current || voice.active) return;
    const abort = new AbortController(); controller.current = abort;
    const body = { ...payload(support), message: text.slice(0, 800), intent };
    const replyId = ++nextId;
    setMessages(all => [...all.slice(-28), { id: ++nextId, role: 'user', text }, { id: replyId, role: 'assistant', text: '' }]);
    setDraft(''); setBusy(true);
    const apply = (event: Parameters<typeof applyChatEvent>[2]) => setMessages(all => applyChatEvent(all, replyId, event));
    try {
      const response = await fetch('/api/tutor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: abort.signal });
      if (!response.ok || !response.body) throw new Error('unavailable');
      const reader = response.body.getReader(), decoder = new TextDecoder();
      let buffer = '', got = false;
      for (;;) {
        const chunk = await reader.read();
        buffer += decoder.decode(chunk.value, { stream: !chunk.done });
        const lines = buffer.split('\n'); buffer = lines.pop()!;
        for (const line of lines) if (line.trim()) { const event = JSON.parse(line); if (event.type === 'replace') got = true; apply(event); }
        if (chunk.done) break;
      }
      if (!got) throw new Error('incomplete');
    } catch {
      apply({ type: 'mode', mode: 'guided', reason: abort.signal.aborted ? 'cancelled' : 'offline' });
      apply({ type: 'replace', text: abort.signal.aborted ? 'Response stopped.' : offline(text) });
    } finally { if (controller.current === abort) controller.current = null; setBusy(false); }
  }
  const rate = (id: number, value: 'helpful' | 'confused') => {
    setMessages(all => all.map(m => m.id === id ? { ...m, feedback: value } : m));
    if (value === 'confused') void send('I’m still confused. Can you explain it more simply?', 'explain', confusion + 1);
  };
  return <aside className="ollie-panel" role="dialog" aria-label="Ollie, your reading companion">
    <header><Ollie size={44} greeting={!messages.length} /><div><h2>Ollie</h2><p className="small">{request.practice ? 'Chapter practice' : `Scene ${scene.id}, ${scene.title}`}</p></div><button type="button" className="icon-button" onClick={closeOllie} aria-label="Close Ollie"><X size={20} /></button></header>
    <div className="ollie-log" ref={log} role="log" aria-live="polite">
      {!messages.length && !voice.transcript.length && <div className="ollie-hello"><p>Hi, I’m Ollie. Ask me about a word, a line, or what you make of this scene. I only know the story as far as this page, so nothing gets spoiled.</p>
        <div className="ollie-prompts">{prompts.map(p => <button type="button" key={p.label} className="button-quiet" disabled={busy || voice.active} onClick={() => void send(p.text, p.intent)}>{p.label}</button>)}</div></div>}
      {messages.map(m => <div key={m.id} className={`bubble bubble-${m.role}`}><span className="sr-only">{m.role === 'user' ? 'You' : 'Ollie'}: </span>
        <p>{m.text || <span className="thinking">Thinking…</span>}</p>
        {m.sources?.filter(s => s.kind !== 'definition' || s.text).map(s => <blockquote key={s.id}><span className="kicker">{s.kind === 'poe' ? 'Poe' : s.kind === 'definition' ? 'Definition' : 'Retelling'} · {s.title}</span>{s.text}</blockquote>)}
        {m.role === 'assistant' && m.text && <div className="bubble-foot"><span>{m.mode === 'live' ? 'AI response' : m.reason === 'cancelled' ? '' : 'Written guidance'}</span>
          {m.reason !== 'cancelled' && (m.feedback ? <span>{m.feedback === 'helpful' ? 'Glad that helped' : 'Trying another way'}</span> : <><button type="button" onClick={() => rate(m.id, 'helpful')}>That helped</button><button type="button" disabled={busy} onClick={() => rate(m.id, 'confused')}>Still confused</button></>)}</div>}
      </div>)}
      {voice.transcript.map(line => <div key={line.id} className={`bubble bubble-${line.role}`}><span className="kicker">{line.role === 'user' ? 'You said' : 'Ollie said'}</span><p>{line.interrupted ? 'Interrupted before the end.' : line.text || '…'}</p></div>)}
    </div>
    {(voice.active || voice.message) && <div className="voice-strip" role="status"><span className={`voice-dot voice-${face.phase}`} aria-hidden="true" /><span>{voice.active ? `${face.label}${voice.remaining <= 30 ? ` ${voice.remaining}s left` : ''}` : voice.message}</span>
      {voice.active && <><button type="button" className="icon-button" aria-pressed={voice.muted} aria-label={voice.muted ? 'Unmute microphone' : 'Mute microphone'} onClick={voice.toggleMute}>{voice.muted ? <MicOff size={18} /> : <Mic size={18} />}</button><button type="button" className="icon-button" aria-label="End voice" onClick={voice.end}><PhoneOff size={18} /></button></>}</div>}
    {selection && <p className="ollie-selection"><span>About “{selection.text.length > 70 ? `${selection.text.slice(0, 70)}…` : selection.text}”</span><button type="button" className="icon-button" aria-label="Remove selected passage" onClick={() => setSelection(undefined)}><X size={15} /></button></p>}
    <form onSubmit={e => { e.preventDefault(); if (busy) controller.current?.abort(); else void send(draft); }}>
      <label className="sr-only" htmlFor="ollie-input">Ask Ollie</label>
      <textarea id="ollie-input" ref={input} rows={2} maxLength={800} value={draft} disabled={voice.active} placeholder={voice.active ? 'Voice is on' : 'Ask about this scene…'} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(draft); } }} />
      {voice.available && !voice.active && <button type="button" className="icon-button" aria-label="Talk with Ollie by voice (uses your microphone)" disabled={busy} onClick={() => voice.start(payload())}><Mic size={20} /></button>}
      <button type="submit" className="icon-button send" disabled={!busy && (!draft.trim() || voice.active)} aria-label={busy ? 'Stop response' : 'Send'}>{busy ? <Square size={18} /> : <Send size={18} />}</button>
    </form>
    <p className="ollie-fine">Ollie can make mistakes. Please don’t share personal details.{voice.available ? ' Voice is AI-generated and limited to three minutes.' : ''}</p>
  </aside>;
}
