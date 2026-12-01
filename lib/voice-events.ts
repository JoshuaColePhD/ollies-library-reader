export type VoiceStatus = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'disconnected';
export type VoiceLine = { id: string; previousId?: string; role: 'user' | 'assistant'; text: string; interrupted?: boolean; complete?: boolean };
export type VoiceEvent = { type: string; item_id?: string; previous_item_id?: string; delta?: string; transcript?: string; item?: { id: string; role: string }; response?: { status: string } };
export function reduceTranscript(lines: VoiceLine[], event: VoiceEvent): VoiceLine[] {
  const id = event.item_id || event.item?.id;
  if (!id) return lines;
  const user = event.type.startsWith('conversation.item.input_audio_transcription');
  const output = event.type.startsWith('response.output_audio_transcript');
  const created = ['conversation.item.created', 'conversation.item.added'].includes(event.type) && ['user', 'assistant'].includes(event.item?.role || '');
  const truncated = event.type === 'conversation.item.truncated';
  if (!user && !output && !created && !truncated) return lines;
  const copy = [...lines];
  let i = copy.findIndex(l => l.id === id);
  if (i < 0) { copy.push({ id, role: user || event.item?.role === 'user' ? 'user' : 'assistant', text: '' }); i = copy.length - 1; }
  const line = { ...copy[i] };
  if (created) { line.previousId = event.previous_item_id; line.role = event.item!.role as VoiceLine['role']; }
  if (truncated) { line.text = ''; line.interrupted = true; line.complete = true; }
  if (!line.interrupted && !line.complete) {
    if (typeof event.transcript === 'string') { line.text = event.transcript.slice(0, 4000); line.complete = true; }
    else if (typeof event.delta === 'string') line.text = (line.text + event.delta).slice(0, 4000);
  }
  copy[i] = line;
  // Reconcile order by the provider's item chain, not transcript arrival times.
  for (let n = 0; n < copy.length; n++) for (let j = 0; j < copy.length; j++) {
    const previous = copy.findIndex(l => l.id === copy[j].previousId);
    if (previous > j) { const [entry] = copy.splice(j, 1); copy.splice(previous, 0, entry); }
  }
  return copy.slice(-40);
}
