import type { ChatSource } from './chat-sources';
export type ChatMessage = { id: number; role: 'user' | 'assistant'; text: string; mode?: string; reason?: string; sources?: ChatSource[]; feedback?: 'helpful' | 'confused' };
/** Target a particular reply, never whichever message happens to be last. */
export function applyChatEvent(messages: ChatMessage[], replyId: number, event: { type: string; text?: string; mode?: string; reason?: string; sources?: ChatSource[] }): ChatMessage[] {
  return messages.map(message => {
    if (message.id !== replyId || message.role !== 'assistant') return message;
    if (event.type === 'mode') return { ...message, mode: event.mode, reason: event.reason };
    if (event.type === 'evidence') return { ...message, sources: Array.isArray(event.sources) ? event.sources.slice(0, 2) : [] };
    if (event.type === 'replace' && typeof event.text === 'string') return { ...message, text: event.text };
    if (event.type === 'delta' && typeof event.text === 'string') return { ...message, text: message.text + event.text };
    return message;
  });
}
