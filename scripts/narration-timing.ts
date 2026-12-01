import { createOpenAI } from '@ai-sdk/openai';
import { experimental_transcribe as transcribe } from 'ai';
import { pcmToWav, wavDuration } from './realtime-narration';

export async function transcribeNarration(audio: Buffer) {
  const duration = wavDuration(audio);
  // Brief padding prevents the recognizer from swallowing a title at sample zero.
  // Remove only that known offset from returned times; never interpolate words.
  const padded = pcmToWav(Buffer.concat([Buffer.alloc(24000), audio.subarray(44), Buffer.alloc(24000)]));
  // Only Whisper currently supplies the real word timestamps required here.
  // Deprecated: replace this stage before February 26, 2027.
  const model = createOpenAI().transcription('whisper-1');
  const generate = model.doGenerate.bind(model);
  model.doGenerate = async options => {
    const result = await generate(options);
    const body = result.response.body as { words?: { word: string; start: number; end: number }[] };
    if (!Array.isArray(body?.words) || !body.words.length || body.words.some(word => typeof word.word !== 'string' || !Number.isFinite(word.start) || !Number.isFinite(word.end))) {
      throw new Error('OpenAI did not return usable word timestamps; track remains unpublished.');
    }
    // SDK v6 prefers segment timestamps when both are returned. Keep words.
    return { ...result, segments: body.words.map(word => ({ text: word.word, startSecond: Math.max(0, word.start - .5), endSecond: Math.min(duration, word.end - .5) })) };
  };
  try {
    return await transcribe({ model, audio: padded, providerOptions: { openai: { timestampGranularities: ['word'], language: 'en', prompt: 'Terms and phrases: lower arches; in wine; mould; half of a century. Literary vocabulary and spellings: Poe, Montresor, Fortunato, Luchesi, Amontillado, nitre, impunity, immolation, wont, connoisseurship, roquelaire, palazzo, fettered, re-echoed, imbedded. Scene titles include The niche, The crest, The nitre, The toast, and Fifty years. Latin: Nemo me impune lacessit. In pace requiescat.' } }, maxRetries: 0, abortSignal: AbortSignal.timeout(90000) });
  } catch {
    // Provider errors may contain request/response bodies; never log them.
    throw new Error('Word timing failed. Audio remains staged. Check OpenAI access and use --generate --retry-timing to retry without regenerating audio.');
  }
}
