import type { VoiceStatus } from './voice-events';

export function composerAction(draft: string, busy: boolean, voiceMode: boolean) {
  if (busy) return 'stop';
  if (voiceMode) return 'text';
  return draft.trim() ? 'send' : 'voice';
}

/** Visual states come from the connection, never from a simulated audio level. */
export function voicePresentation(status: VoiceStatus, muted: boolean, available: boolean | null) {
  if (status === 'connecting') return { phase: 'connecting', label: 'Connecting to Ollie…' } as const;
  if (status === 'speaking') return { phase: 'speaking', label: 'Ollie is speaking' } as const;
  if (status === 'listening' || status === 'thinking') {
    if (muted) return { phase: 'muted', label: 'Microphone muted' } as const;
    return status === 'listening' ? { phase: 'listening', label: 'I’m listening.' } as const : { phase: 'thinking', label: 'Thinking with you…' } as const;
  }
  if (available === null) return { phase: 'checking', label: 'Getting voice ready…' } as const;
  if (!available) return { phase: 'unavailable', label: 'Voice isn’t connected yet.' } as const;
  if (status === 'disconnected') return { phase: 'ended', label: 'Ready when you are.' } as const;
  return { phase: 'ready', label: 'Let’s talk it through.' } as const;
}
export type VoicePhase = ReturnType<typeof voicePresentation>['phase'];
