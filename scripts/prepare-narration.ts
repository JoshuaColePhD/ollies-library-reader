import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadLocalEnv } from './load-env';
import { generateNarration, wavDuration } from './realtime-narration';
import { transcribeNarration } from './narration-timing';
import { lesson, questionSlides, type Slide } from '../lib/lesson';
import { alignWords, alignWordCues, narrationText, textHash, validTrack, type NarrationTrack, type NarrationManifest } from '../lib/narration';
import { narrator, questionDirection, sceneDirection } from '../content/lessons/cask-of-amontillado/narrator';
import { reviewNarration, audioMetrics, audioHash, audioReviewRevision, audioReviewModel, approvedAudioReview, parseAudioReview } from './narration-review';

// Explicit offline tool. No generation is performed by the app or during a build.
async function main() {
  loadLocalEnv();
  const args = process.argv.slice(2);
  const generate = args.includes('--generate');
  const reviewAudio = args.includes('--review');
  if (args.includes('--regenerate') && !generate) throw new Error('--regenerate requires --generate.');
  if ([generate, reviewAudio, args.includes('--dry-run'), args.some(a => a.startsWith('--publish='))].filter(Boolean).length > 1) throw new Error('Choose only one operation: --generate, --review, --dry-run, or --publish.');
  const publishId = args.find(a => a.startsWith('--publish='))?.split('=')[1];
  const only = args.find(a => a.startsWith('--scene='))?.split('=')[1];
  const manifestPath = resolve('content/lessons/cask-of-amontillado/narration-manifest.json');
  const manifest: NarrationManifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const staging = resolve('.narration-review');
  const publicDir = resolve('public/lessons/cask-of-amontillado/narration');
  const slides: Slide[] = [...lesson.sections.flatMap(s => s.slides), ...questionSlides];
  if (only && !slides.some(s => s.id === only)) throw new Error('Unknown --scene ID.');
  if (publishId) {
    const slide = slides.find(s => s.id === publishId);
    if (!slide) throw new Error('Unknown scene.');
    const review = JSON.parse(await readFile(resolve(staging, `${publishId}.json`), 'utf8'));
    const track: NarrationTrack = { ...review.track, words: Array.isArray(review.words) ? alignWordCues(slide, review.words, review.track.duration) : undefined, reviewed: true, reviewMethod: args.includes('--automated') ? 'automated-audio' : 'human-listening' };
    if (review.issues.length || !validTrack(slide, track)) throw new Error('Resolve transcript/timing issues in the review file before publishing.');
    const direction = slide.type === 'story' ? sceneDirection[slide.id] : questionDirection;
    const version = textHash([narrator.revision, narrator.model, narrator.voice, narrator.shared, direction, narrationText(slide)].join('\n'));
    if (track.version !== version) throw new Error('Narrator directions changed; prepare this track again.');
    if (track.src !== `/lessons/cask-of-amontillado/narration/${slide.id}-${version}.wav`) throw new Error('Unexpected narration asset path.');
    const audio = await readFile(resolve(staging, `${slide.id}-${version}.wav`));
    if (Math.abs(wavDuration(audio) - track.duration) > .05) throw new Error('Recording duration differs from the reviewed track.');
    if (args.includes('--automated')) {
      const result = review.audioReview;
      if (!result || result.revision !== audioReviewRevision || result.version !== version || result.sha256 !== audioHash(audio)
        || !approvedAudioReview(parseAudioReview(JSON.stringify(result.result))) || result.acousticIssues?.length !== 0
        || alignWords(slide, review.words, track.duration).issues.length) throw new Error('A passing audio review of this exact recording is required for automated publication.');
    }
    await mkdir(publicDir, { recursive: true });
    await writeFile(resolve(publicDir, `${slide.id}-${version}.wav`), audio);
    manifest.tracks[slide.id] = track;
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    console.log(`Published reviewed track: ${slide.id} (${track.reviewMethod})`); return;
  }
  if ((generate || reviewAudio) && !process.env.OPENAI_API_KEY) throw new Error('Set OPENAI_API_KEY securely in .env.local or the local shell before generation/review. Never use a NEXT_PUBLIC_ key.');
  for (const slide of slides.filter(s => !only || s.id === only)) {
    const text = narrationText(slide);
    const direction = slide.type === 'story' ? sceneDirection[slide.id] : questionDirection;
    if (!direction) throw new Error(`Missing direction: ${slide.id}`);
    const version = textHash([narrator.revision, narrator.model, narrator.voice, narrator.shared, direction, text].join('\n'));
    if (reviewAudio) {
      const path = resolve(staging, `${slide.id}.json`);
      const staged = JSON.parse(await readFile(path, 'utf8'));
      if (staged.track?.version !== version || staged.track.canonicalText !== text) throw new Error(`Prepare current narration before reviewing ${slide.id}.`);
      const audio = await readFile(resolve(staging, `${slide.id}-${version}.wav`));
      const metrics = audioMetrics(audio, text);
      if (Math.abs(metrics.duration - staged.track.duration) > .05) throw new Error('Recording changed after timing preparation. Run --generate --retry-timing before audio review.');
      const aligned = alignWords(slide, staged.words, metrics.duration);
      const sha256 = audioHash(audio);
      const acousticIssues = [
        ...(metrics.rmsDbFS === null || metrics.rmsDbFS < -35 ? ['Silent or excessively quiet audio'] : []),
        ...(metrics.clippedSamples > metrics.duration * 24000 * .0001 ? ['Clipping needs review'] : []),
        ...(metrics.wordsPerMinute < (slide.type === 'question' ? 60 : 90) || metrics.wordsPerMinute > 210 ? ['Overall pacing outside review range'] : []),
      ];
      staged.track.cues = aligned.cues; staged.track.words = alignWordCues(slide, staged.words, metrics.duration); staged.issues = aligned.issues; staged.warnings = aligned.warnings;
      const cached = staged.audioReview;
      if (cached?.sha256 === sha256 && cached.version === version && cached.revision === audioReviewRevision) {
        cached.acousticIssues = acousticIssues; cached.metrics = metrics;
        await writeFile(path, JSON.stringify(staged, null, 2) + '\n');
        console.log(`${slide.id}: audio review already recorded (${cached.result.decision}); ${aligned.issues.length} timing/text issues`); continue;
      }
      const result = await reviewNarration({ apiKey: process.env.OPENAI_API_KEY!, model: narrator.model, audio, text, direction: `${narrator.shared}\n${direction}` });
      staged.audioReview = { revision: audioReviewRevision, version, sha256, model: audioReviewModel, reviewedAt: new Date().toISOString(), method: 'audio-input-model-review', humanListening: false, metrics, acousticIssues, result };
      await writeFile(path, JSON.stringify(staged, null, 2) + '\n');
      console.log(`${slide.id}: audio ${result.decision}; ${metrics.wordsPerMinute} wpm; ${aligned.issues.length} timing/text issues; ${acousticIssues.length} acoustic issues`);
      continue;
    }
    const current = manifest.tracks[slide.id];
    if (!args.includes('--regenerate') && current?.version === version && validTrack(slide, current)) {
      try { await access(resolve('public', current.src.slice(1))); console.log(`${slide.id}: unchanged`); continue; } catch { /* recover missing asset */ }
    }
    console.log(`${slide.id}: ${generate ? 'preparing' : 'needs preparation'} · ${slide.title}`);
    if (!generate) continue;
    let previousReview;
    try {
      const staged = JSON.parse(await readFile(resolve(staging, `${slide.id}.json`), 'utf8'));
      previousReview = staged.audioReview;
      if (!args.includes('--retry-timing') && !args.includes('--regenerate') && staged.track?.version === version) {
        await access(resolve(staging, `${slide.id}-${version}.wav`));
        console.log(`${slide.id}: already staged; review before publishing`); continue;
      }
    } catch { /* New or interrupted preparation. */ }
    await mkdir(staging, { recursive: true });
    const audioPath = resolve(staging, `${slide.id}-${version}.wav`);
    let audio: Buffer;
    try {
      if (args.includes('--regenerate')) {
        const old = await readFile(audioPath);
        await writeFile(resolve(staging, `${slide.id}-${version}-previous-${audioHash(old).slice(0, 8)}.wav`), old);
        throw new Error('Explicit regeneration requested.');
      }
      audio = await readFile(audioPath);
    }
    catch {
      const speech = await generateNarration({ apiKey: process.env.OPENAI_API_KEY!, model: narrator.model, text, voice: narrator.voice, instructions: `${narrator.shared}\nScene direction: ${direction}` });
      audio = speech.audio;
      await writeFile(audioPath, audio);
      await writeFile(`${audioPath}.transcript.txt`, speech.transcript + '\n');
    }
    const duration = wavDuration(audio);
    const transcript = await transcribeNarration(audio);
    const aligned = alignWords(slide, transcript.segments, duration);
    const track: NarrationTrack = { slideId: slide.id, textHash: textHash(text), canonicalText: text, version, src: `/lessons/cask-of-amontillado/narration/${slide.id}-${version}.wav`, duration, cues: aligned.cues, words: alignWordCues(slide, transcript.segments, duration), reviewed: false };
    const audioReview = previousReview?.version === version && previousReview?.sha256 === audioHash(audio) ? previousReview : undefined;
    await writeFile(resolve(staging, `${slide.id}.json`), JSON.stringify({ track, direction, generation: { model: narrator.model, voice: narrator.voice, format: 'wav-pcm16-24khz', timestampModel: 'whisper-1' }, transcript: transcript.text, words: transcript.segments, issues: aligned.issues, warnings: aligned.warnings, audioReview, review: 'Use --review for a separate automated audio check, or listen for pronunciation, scene tone, continuity, ambiguity, and sentence timing. Automated review is not human listening.' }, null, 2) + '\n');
    console.log(`Review required: ${slide.id} (${aligned.issues.length} alignment issues). Audio remains outside public assets.`);
  }
}
main().catch(error => { console.error(error instanceof Error && !('url' in error || 'responseBody' in error || 'requestBodyValues' in error) ? error.message : 'OpenAI timing preparation failed. Audio remains staged; check account access and retry with --retry-timing.'); process.exitCode = 1; });
