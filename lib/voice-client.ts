import { reduceTranscript, type VoiceLine, type VoiceStatus, type VoiceEvent } from './voice-events';
import { voiceResponse } from './answer-boundary';
export type VoiceSnapshot = { status: VoiceStatus; message: string; muted: boolean; remaining: number; transcript: VoiceLine[] };
export const freshVoice = (): VoiceSnapshot => ({ status: 'idle', message: '', muted: false, remaining: 180, transcript: [] });
type Connection = { pc?: RTCPeerConnection; stream?: MediaStream; audio?: HTMLAudioElement; channel?: RTCDataChannel; lease?: string; timeout?: ReturnType<typeof setTimeout>; clock?: ReturnType<typeof setInterval>; checkpointAttempted?: boolean; latestInputId?: string; responseActive?: boolean; pending?: { id: string; text: string } };

/** Owns media independently of rendering. Every callback belongs to one connection. */
export class VoiceClient {
  private current: Connection | null = null;
  private state = freshVoice();
  constructor(private notify: (snapshot: VoiceSnapshot) => void) {}
  get active() { return this.current !== null; }
  private update(patch: Partial<VoiceSnapshot>) { this.state = { ...this.state, ...patch }; this.notify(this.state); }
  private endLease(lease: string) {
    void fetch('/api/voice/end', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lease }), keepalive: true }).catch(() => {});
  }
  reset() { this.end(''); this.state = freshVoice(); this.notify(this.state); }
  end(notice = 'Voice ended. You can continue in text.') {
    const c = this.current; this.current = null;
    if (c) {
      clearTimeout(c.timeout); clearInterval(c.clock);
      c.channel?.close(); c.stream?.getTracks().forEach(t => t.stop()); c.pc?.close();
      if (c.audio) { c.audio.pause(); c.audio.srcObject = null; }
      if (c.lease) this.endLease(c.lease);
    }
    this.update({ status: 'disconnected', muted: false, ...(notice ? { message: notice } : {}) });
  }
  toggleMute() {
    if (!this.current?.stream) return;
    const muted = !this.state.muted;
    this.current.stream.getAudioTracks().forEach(track => { track.enabled = !muted; }); this.update({ muted });
  }
  async start(payload: Record<string, unknown>) {
    if (this.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') { this.update({ message: 'This browser cannot use live voice. Ollie is available in text.' }); return; }
    const c: Connection = {}; this.current = c;
    const valid = () => this.current === c;
    this.update({ message: '', transcript: [], status: 'connecting', remaining: 180 });
    c.timeout = setTimeout(() => { if (valid()) this.end('The connection took too long. Try again or continue in text.'); }, 30000);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!valid()) { stream.getTracks().forEach(t => t.stop()); return; }
      c.stream = stream;
      const pc = new RTCPeerConnection(); c.pc = pc;
      const audio = new Audio(); audio.autoplay = true; c.audio = audio;
      pc.ontrack = event => {
        if (!valid()) return;
        audio.srcObject = event.streams[0] || new MediaStream([event.track]);
        void audio.play().catch(() => { if (valid()) this.end('Audio playback was blocked. Please try again or continue in text.'); });
      };
      stream.getTracks().forEach(track => pc.addTrack(track, stream));
      const channel = pc.createDataChannel('oai-events'); c.channel = channel;
      const answered = new Set<string>();
      const respond = () => {
        if (!valid() || !c.pending || c.responseActive || channel.readyState !== 'open') return;
        const turn = c.pending; c.pending = undefined;
        if (turn.id !== c.latestInputId) return;
        // VAD still detects speech and interruptions; only a completed transcript
        // can trigger a reply. Restricted requests receive a context-free redirect.
        try {
          channel.send(JSON.stringify(voiceResponse(turn.text, c.checkpointAttempted === true)));
          c.responseActive = true;
        } catch { this.end('Voice disconnected. You can continue in text.'); }
      };
      channel.onmessage = event => {
        if (!valid()) return;
        let data: VoiceEvent;
        try { data = JSON.parse(event.data); } catch { return; }
        this.update({ transcript: reduceTranscript(this.state.transcript, data) });
        if (data.type === 'session.created' && !c.clock) {
          clearTimeout(c.timeout); this.update({ status: 'listening' });
          const expires = Date.now() + 180000;
          c.clock = setInterval(() => { if (valid()) this.update({ remaining: Math.max(0, Math.ceil((expires - Date.now()) / 1000)) }); }, 1000);
          c.timeout = setTimeout(() => { if (valid()) this.end('Your three-minute conversation is complete. Continue in text or start another conversation.'); }, 180000);
        }
        if (data.type === 'input_audio_buffer.speech_started') {
          c.latestInputId = data.item_id; c.pending = undefined;
          this.update({ status: 'listening' });
        }
        if (data.type === 'input_audio_buffer.committed' && !c.latestInputId) c.latestInputId = data.item_id;
        if (data.type === 'conversation.item.input_audio_transcription.completed' && data.item_id && data.transcript?.trim() && !answered.has(data.item_id)) {
          answered.add(data.item_id);
          if (!c.latestInputId) c.latestInputId = data.item_id;
          if (data.item_id === c.latestInputId) { c.pending = { id: data.item_id, text: data.transcript }; respond(); }
        }
        if (data.type === 'response.created') c.responseActive = true;
        if (data.type === 'response.done') { c.responseActive = false; if (data.response?.status !== 'failed') respond(); }
        if (data.type === 'input_audio_buffer.speech_stopped' || data.type === 'response.created') this.update({ status: 'thinking' });
        if (data.type === 'output_audio_buffer.started') this.update({ status: 'speaking' });
        if (data.type === 'output_audio_buffer.stopped' || data.type === 'output_audio_buffer.cleared') this.update({ status: 'listening' });
        if (data.type === 'error' || data.type === 'conversation.item.input_audio_transcription.failed' || (data.type === 'response.done' && data.response?.status === 'failed')) this.end('Voice was interrupted by a connection problem. Please continue in text.');
      };
      channel.onclose = () => { if (valid()) this.end('Voice disconnected. Your transcript remains here.'); };
      pc.onconnectionstatechange = () => { if (valid() && ['failed', 'disconnected'].includes(pc.connectionState)) this.end('Voice disconnected. You can continue in text.'); };
      const offer = await pc.createOffer(); if (!valid()) return;
      await pc.setLocalDescription(offer); if (!valid()) return;
      // A successful exchange that arrives after closing still needs terminating.
      const response = await fetch('/api/voice/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, sdp: pc.localDescription?.sdp }) });
      const result = await response.json();
      if (!valid()) { if (result.lease) this.endLease(result.lease); return; }
      if (!response.ok) throw new Error(result.error || 'Voice is unavailable. Continue in text.');
      c.lease = result.lease;
      c.checkpointAttempted = result.checkpointAttempted === true;
      await pc.setRemoteDescription({ type: 'answer', sdp: result.sdp });
    } catch (error) {
      if (valid()) this.end(error instanceof DOMException && error.name === 'NotAllowedError' ? 'Microphone access was not granted. You can keep using Ollie in text.' : error instanceof Error ? error.message : 'Could not connect. Please continue in text.');
    }
  }
}
