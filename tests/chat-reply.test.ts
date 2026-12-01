import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTutorContext, parseTutorInput, CHAT_PROMPT_VERSION } from '../lib/tutor';
import { sourcesAtScene } from '../lib/chat-sources';
import { filterCoaching } from '../lib/coaching';
import { lesson, stories } from '../lib/lesson';
import { authoredReply, fallbackReply, checkedReply, validateDraft, parseReview, newChatTrace, logChatTrace, type ChatModels, type ChatReview } from '../lib/chat-reply';
import { applyChatEvent, type ChatMessage } from '../lib/chat-client';
import { clues } from '../content/lessons/cask-of-amontillado/activities';
import { voiceConfig } from '../lib/voice-server';
const context = (message = 'Why should I doubt Montresor?', sceneId = '1.1') => buildTutorContext(parseTutorInput({ sectionId: lesson.sections.find(s => s.slides.some(p => p.id === sceneId))!.id, slideId: sceneId, attempts: [], message }));
const pass: ChatReview = { grounded: true, relevant: true, spoilerFree: true, checkpointSafe: true, uncertaintyPreserved: true, helpful: true };
const draft = { text: 'Montresor describes injuries but gives no details. That leaves his accusation open to doubt.', kind: 'answer', sourceIds: ['1.1:poe:0'] };
const provider = (review: unknown = pass, value: unknown = draft): ChatModels => ({ draft: async () => ({ value }), review: async () => ({ value: review }) });

test('sources are canonical individual excerpts and exclude all future scenes and glosses', () => {
  for (const scene of stories) {
    const available = sourcesAtScene(scene.id), boundary = stories.indexOf(scene);
    for (const source of available) {
      if (!source.sceneId) continue;
      const original = stories.find(s => s.id === source.sceneId)!;
      assert.ok(stories.indexOf(original) <= boundary);
      assert.ok([original.introduction, ...original.paragraphs, ...original.poe, ...(original.supplementalPoe ?? [])].includes(source.text));
    }
  }
  assert.ok(!sourcesAtScene('1.1').some(s => /fettered|requiescat|nitre/.test(s.id)));
  assert.equal(sourcesAtScene('3.2').filter(s => s.sceneId === '3.2' && s.kind === 'poe').length, 2);
});
test('every text and voice prompt contains the complete current passage and exact Poe excerpts', () => {
  for (const scene of stories) {
    const c = context('Explain this passage.', scene.id);
    const current = c.sources.filter(s => s.sceneId === scene.id);
    assert.deepEqual(current.filter(s => s.kind === 'adaptation').map(s => s.text), [...(scene.introduction ? [scene.introduction] : []), ...scene.paragraphs]);
    assert.deepEqual(current.filter(s => s.kind === 'poe').map(s => s.text), [...scene.poe, ...(scene.supplementalPoe ?? [])]);
    const voice = voiceConfig(c);
    for (const source of current) {
      assert.ok(c.system.includes(JSON.stringify(source)), source.id);
      assert.ok(voice.instructions.includes(JSON.stringify(source)), source.id);
    }
  }
});
test('source IDs stay unique and stable as permitted earlier evidence grows', () => {
  let previous = sourcesAtScene(stories[0].id);
  for (const scene of stories) {
    const current = sourcesAtScene(scene.id);
    assert.equal(new Set(current.map(s => s.id)).size, current.length);
    for (const source of previous) assert.deepEqual(current.find(s => s.id === source.id), source);
    for (const term of scene.glosses) assert.equal(current.find(s => s.id === `glossary:${term}`)?.text, lesson.glossary[term]);
    previous = current;
  }
  assert.deepEqual(sourcesAtScene('unknown'), []);
});
test('collected clues cannot inject checkpoint feedback into text or voice prompts', () => {
  for (const scene of stories) {
    const c = buildTutorContext(parseTutorInput({
      sectionId: lesson.sections.find(s => s.slides.includes(scene))!.id,
      slideId: scene.id, message: 'Explain this passage.', attempts: [],
      collectedClueIds: clues.map(clue => clue.id),
    }));
    const filtered = filterCoaching(scene.id, c.input);
    assert.ok(filtered.clues.every(clue => !('interpretation' in clue)));
    for (const clue of clues) {
      if (!clue.interpretation) continue;
      assert.ok(!c.system.includes(JSON.stringify(clue.interpretation)), `${scene.id}: text contains clue feedback ${clue.id}`);
      assert.ok(!voiceConfig(c).instructions.includes(JSON.stringify(clue.interpretation)), `${scene.id}: voice contains clue feedback ${clue.id}`);
    }
    assert.doesNotMatch(c.system, /"(?:correctIndex|correct|rationale|feedback|explanation|options)":/);
  }
});
test('selection normalizes rendered whitespace and supports both story bullets but not other scenes', () => {
  const scene = stories[0];
  const selected = { sceneId: scene.id, text: scene.paragraphs.join('\n\n') };
  assert.ok(filterCoaching(scene.id, { selectedPassage: selected }).selectedPassage);
  assert.equal(filterCoaching('1.2', { selectedPassage: selected }).selectedPassage, undefined);
  assert.equal(filterCoaching(scene.id, { selectedPassage: { ...selected, text: 'invented passage' } }).selectedPassage, undefined);
});
test('history with unknown or later scene boundaries is excluded, including legacy untagged history', () => {
  const input = parseTutorInput({ message: 'hello', sectionId: 'carnival', slideId: '1.1', history: [{ role: 'assistant', text: 'Future' }, { role: 'assistant', text: 'Future', sceneId: '5.3' }, { role: 'user', text: 'This scene', sceneId: '1.1' }] });
  assert.equal(input.history.length, 1); assert.equal(input.history[0].text, 'This scene');
});
test('ordinary pre-attempt questions are allowed; clear answer-selection requests use authored hints', () => {
  assert.equal(authoredReply(context()), undefined);
  assert.equal(authoredReply(context('Which option is correct?'))?.kind, 'checkpoint_hint');
  assert.equal(authoredReply(context('Write my final reflection.'))?.kind, 'checkpoint_hint');
  assert.equal(authoredReply(context('Hello!'))?.reason, 'authored');
  assert.equal(authoredReply(context('What does impunity mean?', '1.2'))?.sources[0].id, 'glossary:impunity');
  assert.equal(authoredReply(context('What does fettered mean?')), undefined);
});
test('fallback help answers a reader interpretation with the best earlier evidence', () => {
  const c = context('I think Montresor may be exaggerating his injury. What detail supports or complicates that reading?', '1.2');
  const result = fallbackReply(c, 'review-rejected');
  assert.match(result.text, /gives no example of them and never describes the insult/i);
  assert.match(result.text, /does not prove he is exaggerating/i);
  assert.equal(result.sources[0].id, '1.1:poe:0');
});
test('fallback help turns a pacing complaint into a specific reading observation', () => {
  const result = fallbackReply(context('Counting bricks is just boring.', '4.2'), 'review-rejected');
  assert.match(result.text, /counted layers can feel repetitive/i);
  assert.match(result.text, /turns that slow rhythm into suspense/i);
  assert.equal(result.sources[0].id, '4.2:adaptation:1');
});
test('prompt keeps answer keys out and uses companion rather than compulsory tutoring behavior', () => {
  const c = context(); const q = lesson.items[c.story.questionId];
  assert.match(c.system, /reading companion/);
  assert.match(c.system, /Explain words and passages before/);
  assert.doesNotMatch(c.system, /correctIndex|"correct":|Deterministic authored hints handle all/);
  if (q.feedback) assert.ok(!c.system.includes(q.feedback));
});
test('invalid IDs, missing evidence, fabricated or altered quote strings, and excessive questions fail closed', () => {
  for (const value of [{ ...draft, sourceIds: ['5.1:poe:0'] }, { ...draft, sourceIds: [] }, { ...draft, sourceIds: ['1.1:poe:0', '1.1:poe:0'] }, { ...draft, text: 'He says “I know[s] revenge.”' }, { ...draft, text: 'What? Why?' }, { ...draft, text: 'word '.repeat(101) }, null]) assert.throws(() => validateDraft(value, context()));
  assert.throws(() => parseReview({ grounded: true }));
});
test('approved reply waits for review and returns only canonical references', async () => {
  let release!: (value: { value: unknown }) => void; let settled = false;
  const c = context(), trace = newChatTrace(c.story.id);
  const pending = checkedReply(c, new AbortController().signal, trace, { ...provider(), review: () => new Promise(resolve => { release = resolve; }) }).then(reply => { settled = true; return reply; });
  await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
  release({ value: pass }); const result = await pending;
  assert.equal(result.text, draft.text); assert.equal(result.mode, 'live');
  assert.equal(result.sources[0].text, stories[0].poe[0]); assert.equal(trace.calls, 2);
});
test('any reviewer failure returns authored help without the rejected text', async () => {
  for (const key of Object.keys(pass)) {
    const result = await checkedReply(context(), new AbortController().signal, newChatTrace('1.1'), provider({ ...pass, [key]: false }));
    assert.equal(result.reason, 'review-rejected'); assert.notEqual(result.text, draft.text); assert.equal(result.mode, 'guided');
  }
});
test('malformed draft never reaches review and malformed review never releases the draft', async () => {
  const trace = newChatTrace('1.1'); const model = provider(pass, { ...draft, sourceIds: ['future'] }); model.review = async () => { throw new Error('Should not run'); };
  assert.equal((await checkedReply(context(), new AbortController().signal, trace, model)).reason, 'validation'); assert.equal(trace.calls, 1);
  assert.equal((await checkedReply(context(), new AbortController().signal, newChatTrace('1.1'), provider({}))).mode, 'guided');
});
test('abort during generation prevents review and abort during review prevents publication', async () => {
  for (const phase of ['draft', 'review'] as const) {
    const abort = new AbortController(), model = provider(); let calls = 0;
    model[phase] = async () => { calls++; abort.abort(); return { value: phase === 'draft' ? draft : pass }; };
    await assert.rejects(checkedReply(context(), abort.signal, newChatTrace('1.1'), model)); assert.equal(calls, 1);
  }
});
test('provider failure and timeout produce authored evidence without provider error bodies', async () => {
  const bad = provider(); bad.draft = async () => { throw new Error('SECRET and reader text'); };
  const result = await checkedReply(context(), new AbortController().signal, newChatTrace('1.1'), bad);
  assert.equal(result.reason, 'unavailable'); assert.doesNotMatch(result.text, /SECRET/);
  const signal = AbortSignal.abort(new DOMException('Expired', 'TimeoutError'));
  assert.equal((await checkedReply(context(), signal, newChatTrace('1.1'))).reason, 'timeout');
});
test('trace allowlist contains no conversation, audio, or unexpected error fields', t => {
  const logs: string[] = []; t.mock.method(console, 'info', (value: string) => logs.push(value));
  logChatTrace(Object.assign(newChatTrace('1.1'), { message: 'SECRET', audio: 'SECRET', error: 'SECRET', text: 'SECRET' }));
  assert.doesNotMatch(logs[0], /SECRET/); assert.equal(JSON.parse(logs[0]).promptVersion, CHAT_PROMPT_VERSION);
});
test('late events target only their own reply; source events preserve text and old events remain compatible', () => {
  const messages: ChatMessage[] = [{ id: 1, role: 'assistant', text: 'First' }, { id: 2, role: 'assistant', text: '' }];
  const sourced = applyChatEvent(messages, 2, { type: 'evidence', sources: sourcesAtScene('1.1').slice(0, 1) });
  assert.equal(sourced[1].text, ''); assert.equal(sourced[1].sources?.length, 1);
  const late = applyChatEvent(sourced, 1, { type: 'replace', text: 'Old reply' }); assert.equal(late[1].text, '');
  assert.equal(applyChatEvent(late, 2, { type: 'delta', text: 'Approved' })[1].text, 'Approved');
  assert.deepEqual(applyChatEvent(late, 99, { type: 'replace', text: 'Missing' }), late);
});
