import type { PlayableTrack } from './narration';
export type AudioPort = Pick<HTMLAudioElement, 'currentTime' | 'playbackRate' | 'play' | 'pause' | 'addEventListener' | 'removeEventListener' | 'load'> & { src?: string };
export type PlayerState = { track?: PlayableTrack; queue?: PlayableTrack[]; queueIndex?: number; status: 'idle' | 'playing' | 'paused' | 'ended' | 'error'; time: number; rate: number };
export function playbackTimeline(state: PlayerState) {
  const queue = state.queue ?? (state.track ? [state.track] : []);
  const index = state.queueIndex ?? 0;
  const offset = queue.slice(0, index).reduce((sum, track) => sum + track.duration, 0);
  return { time: offset + state.time, duration: queue.reduce((sum, track) => sum + track.duration, 0), index };
}
export class AudioPlayer {
  state: PlayerState = { status: 'idle', time: 0, rate: 1 };
  private audio?: AudioPort;
  private generation = 0;
  private playRequest = 0;
  private wantsPlayback = false;
  private clean = () => {};
  constructor(private create: (src: string) => AudioPort, private changed: (state: PlayerState) => void) {}
  get currentTime() { return this.audio?.currentTime ?? this.state.time; }
  private emit(patch: Partial<PlayerState>) { this.state = { ...this.state, ...patch }; this.changed(this.state); }
  select(track: PlayableTrack) {
    this.stop();
    this.loadTrack(track);
  }
  selectQueue(tracks: PlayableTrack[], index = 0) {
    this.stop();
    if (!tracks.length) return;
    const bounded = Math.max(0, Math.min(tracks.length - 1, index));
    this.loadTrack(tracks[bounded], [...tracks], bounded);
  }
  private loadTrack(track: PlayableTrack, queue?: PlayableTrack[], queueIndex?: number) {
    ++this.generation; ++this.playRequest;
    this.clean();
    this.wantsPlayback = false;
    this.audio?.pause();
    const generation = this.generation;
    // Reuse the gesture-authorized media element between chapter scenes (including iOS).
    const audio = this.audio && 'src' in this.audio ? this.audio : this.create(track.src);
    if (audio === this.audio) { audio.src = track.src; audio.load(); }
    this.audio = audio; audio.playbackRate = this.state.rate;
    this.emit({ track, queue, queueIndex, status: 'paused', time: 0 });
    const events: Record<string, () => void> = {
      timeupdate: () => this.emit({ time: audio.currentTime }),
      playing: () => { if (this.wantsPlayback) this.emit({ status: 'playing' }); else audio.pause(); },
      pause: () => this.emit({ status: 'paused', time: audio.currentTime }),
      ended: () => {
        // A stale event from a replaced source must not skip a scene.
        if (queue && audio.currentTime < track.duration - .25) return;
        if (this.wantsPlayback && queue && queueIndex! < queue.length - 1) {
          this.jump(queueIndex! + 1, 0, true);
        } else { this.wantsPlayback = false; this.emit({ status: 'ended', time: track.duration }); }
      },
      error: () => { this.wantsPlayback = false; audio.pause(); this.emit({ status: 'error' }); },
    };
    const listeners = Object.entries(events).map(([event, callback]) => {
      const handler = () => { if (generation === this.generation) callback(); };
      audio.addEventListener(event, handler); return [event, handler] as const;
    });
    this.clean = () => listeners.forEach(([event, handler]) => audio.removeEventListener(event, handler));
  }
  async play() {
    const generation = this.generation;
    const request = ++this.playRequest;
    this.wantsPlayback = true;
    if (!this.audio) return;
    if (this.state.status === 'ended' || this.state.time >= (this.state.track?.duration ?? Infinity)) {
      if (this.state.queue) { this.jump(0, 0, true); return; }
      this.seek(0);
    }
    try { await this.audio.play(); if (generation === this.generation && request === this.playRequest) this.emit({ status: 'playing' }); }
    catch { if (generation === this.generation && request === this.playRequest) this.emit({ status: 'error' }); }
  }
  pause() { ++this.playRequest; this.wantsPlayback = false; this.audio?.pause(); if (this.state.track && this.state.status !== 'error') this.emit({ status: 'paused' }); }
  seek(time: number) {
    if (!this.audio || !this.state.track || !Number.isFinite(time)) return;
    const next = Math.max(0, Math.min(this.state.track.duration, time));
    this.audio.currentTime = next; this.emit({ time: next });
  }
  jump(index: number, time = 0, autoplay = this.wantsPlayback) {
    const queue = this.state.queue;
    if (!queue || !Number.isInteger(index) || index < 0 || index >= queue.length) return;
    if (index !== this.state.queueIndex) this.loadTrack(queue[index], queue, index);
    this.seek(time);
    // Seeking from a finished chapter makes this a playable position again.
    if (this.state.status === 'ended') this.emit({ status: 'paused' });
    if (autoplay) void this.play();
  }
  seekTimeline(time: number) {
    if (!this.state.queue || !Number.isFinite(time)) { this.seek(time); return; }
    const queue = this.state.queue;
    let remaining = Math.max(0, Math.min(playbackTimeline(this.state).duration, time));
    let index = 0;
    while (index < queue.length - 1 && remaining >= queue[index].duration) remaining -= queue[index++].duration;
    this.jump(index, remaining);
  }
  speed(rate: number) { if (this.audio) this.audio.playbackRate = rate; this.emit({ rate }); }
  stop() { ++this.playRequest; this.wantsPlayback = false; ++this.generation; this.clean(); this.audio?.pause(); this.audio = undefined; this.emit({ track: undefined, queue: undefined, queueIndex: undefined, status: 'idle', time: 0 }); }
}
