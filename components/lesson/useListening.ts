'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioPlayer, type PlayerState } from '@/lib/audio-player';
import { listeningKey, listeningPreferences, nextPlaybackSpeed, outsideReadingArea, wordAt, type PlayableTrack } from '@/lib/narration';

/** Dispatch to hush narration, for example before live voice opens the microphone. */
export const QUIET_EVENT = 'library:quiet';

export function useListening(tracks: Record<string, PlayableTrack>) {
  const [state, setState] = useState<PlayerState>({ status: 'idle', time: 0, rate: 1 });
  const [follow, setFollow] = useState(true);
  const player = useRef<AudioPlayer | null>(null);

  useEffect(() => {
    const instance = new AudioPlayer(src => new Audio(src), setState);
    player.current = instance;
    try {
      const saved = localStorage.getItem(listeningKey);
      if (saved) { const prefs = listeningPreferences(JSON.parse(saved)); instance.speed(prefs.rate); setFollow(prefs.follow); }
    } catch { /* Defaults are fine. */ }
    const quiet = () => instance.pause();
    window.addEventListener(QUIET_EVENT, quiet);
    return () => { window.removeEventListener(QUIET_EVENT, quiet); instance.stop(); player.current = null; };
  }, []);

  const remember = useCallback((prefs: { rate: number; follow: boolean }) => { try { localStorage.setItem(listeningKey, JSON.stringify(prefs)); } catch { /* Not essential. */ } }, []);

  // Follow along: mark the spoken word directly in the DOM, one attribute per frame.
  useEffect(() => {
    if (state.status !== 'playing' || !follow) return;
    let frame = 0, current: HTMLElement | null = null, currentId: string | undefined;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = () => {
      const word = wordAt(player.current?.state.track, player.current?.currentTime ?? 0);
      if (word && word.id !== currentId) {
        current?.removeAttribute('data-speaking');
        currentId = word.id;
        current = document.querySelector<HTMLElement>(`[data-word="${word.id}"]`);
        current?.setAttribute('data-speaking', '');
        if (current && outsideReadingArea(current.getBoundingClientRect(), 90, innerHeight)) current.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); current?.removeAttribute('data-speaking'); };
  }, [state.status, state.track, follow]);

  return {
    state, follow, tracks,
    toggle(id: string) {
      const instance = player.current, track = tracks[id];
      if (!instance || !track) return;
      if (instance.state.track?.slideId !== id) instance.select(track);
      else if (instance.state.status === 'playing') { instance.pause(); return; }
      void instance.play();
    },
    seek: (time: number) => player.current?.seek(time),
    speed() { const rate = nextPlaybackSpeed(state.rate); player.current?.speed(rate); remember({ rate, follow }); },
    toggleFollow() { setFollow(!follow); remember({ rate: state.rate, follow: !follow }); },
  };
}
export type Listening = ReturnType<typeof useListening>;
