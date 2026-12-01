'use client';
import { Pause, Play } from 'lucide-react';
import type { Listening } from './useListening';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function ListenControl({ id, listening, what, compact = false }: { id: string; listening: Listening; what: string; compact?: boolean }) {
  const track = listening.tracks[id];
  if (!track) return null;
  const { state } = listening;
  const active = state.track?.slideId === id;
  const playing = active && state.status === 'playing';
  return <div className={`listen${active ? ' listen-active' : ''}${compact ? ' listen-compact' : ''}`} role="group" aria-label={`Listen: ${what}`}>
    <button type="button" className="listen-toggle" onClick={() => listening.toggle(id)} aria-label={`${playing ? 'Pause' : 'Listen to'} ${what}`}>
      {playing ? <Pause size={16} fill="currentColor" aria-hidden="true" /> : <Play size={16} fill="currentColor" aria-hidden="true" />}
      <span>{playing ? 'Pause' : 'Listen'}</span>
      {!active && <span className="listen-length">{clock(track.duration)}</span>}
    </button>
    {active && !compact && <>
      <input type="range" min={0} max={track.duration} step={0.5} value={state.time} onChange={e => listening.seek(Number(e.target.value))} aria-label="Position" aria-valuetext={`${clock(state.time)} of ${clock(track.duration)}`} />
      <span className="listen-length">{clock(state.time)} / {clock(track.duration)}</span>
      <button type="button" className="listen-option" onClick={listening.speed} aria-label={`Speed ${state.rate} times. Change speed`}>{state.rate}×</button>
      <button type="button" className="listen-option" aria-pressed={listening.follow} onClick={listening.toggleFollow}>Follow along</button>
    </>}
    {active && state.status === 'error' && <span role="status" className="listen-error">This recording didn’t load. Try again.</span>}
  </div>;
}
