'use client';
import { useEffect, useState } from 'react';
import { VoiceClient, freshVoice } from '@/lib/voice-client';
import { QUIET_EVENT } from './useListening';

/** Live voice. The microphone opens only from the reader’s own click. */
export function useVoice(contextKey: string) {
  const [state, setState] = useState(freshVoice);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [client] = useState(() => new VoiceClient(setState));
  useEffect(() => { client.reset(); return () => client.end(''); }, [client, contextKey]);
  useEffect(() => {
    const abort = new AbortController();
    void fetch('/api/voice/session', { signal: AbortSignal.any([abort.signal, AbortSignal.timeout(5000)]) }).then(r => r.json())
      .then(data => { if (!abort.signal.aborted) setAvailable(data.available === true); })
      .catch(() => { if (!abort.signal.aborted) setAvailable(false); });
    const hide = () => { if (document.hidden && client.active) client.end('Voice ended while you were away. Start again when you’re ready.'); };
    const leave = () => client.end('');
    document.addEventListener('visibilitychange', hide); window.addEventListener('pagehide', leave);
    return () => { abort.abort(); document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', leave); };
  }, [client]);
  return {
    ...state, available, active: ['connecting', 'listening', 'thinking', 'speaking'].includes(state.status),
    start(payload: Record<string, unknown>) { if (available) { window.dispatchEvent(new Event(QUIET_EVENT)); void client.start(payload); } },
    end: () => client.end(), toggleMute: () => client.toggleMute(),
  };
}
