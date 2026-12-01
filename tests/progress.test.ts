import test from 'node:test';
import assert from 'node:assert/strict';
import { clues, predictions, activityKeys } from '../content/lessons/cask-of-amontillado/activities';
import { evidence } from '../content/lessons/cask-of-amontillado/evidence';
import { lesson, sceneQuestion, stories } from '../lib/lesson';
import { canComplete, chapterStatus, collectClue, considerSceneContext, loadProgress, readingCompletion, recordAnswer, recordPrediction, restoreProgress, resumeChapter, STORAGE_KEY, storyComplete } from '../lib/progress';
import { reflectionReady } from '../lib/reflection';
import { milestones } from '../lib/milestones';
import { revealNext, unlockedChapter, visibleThrough } from '../lib/reading';
import { finishChapter, finished, reach, reader } from './helpers';

const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const firstQuestion = sceneQuestion(stories[0]);

test('one scene opens at a time, after any answer to its check', () => {
  let p = reader();
  assert.equal(revealNext(p, 0), p);
  p = recordAnswer(p, firstQuestion, 1);
  assert.equal(visibleThrough(p, 0), 0);
  assert.equal(visibleThrough(revealNext(p, 0), 0), 1);
  assert.equal(recordAnswer(p, firstQuestion, 0), p);
  assert.deepEqual(p.attempts[firstQuestion.id], [1]);
});
test('five chapters unlock in order and the closing chapter needs no answers', () => {
  let p = reader();
  for (let i = 0; i < 5; i++) { assert.equal(unlockedChapter(p), i); p = finishChapter(p, i); assert.equal(p.completed.length, i + 1); }
  assert.ok(p.completedAt); assert.ok(storyComplete(p));
  let closing = reader();
  for (let i = 0; i < 4; i++) closing = finishChapter(closing, i);
  for (const _ of lesson.sections[4].slides) closing = revealNext(closing, 4);
  assert.equal(canComplete(closing, 4), true);
});
test('reload keeps the frontier, notes and cursor; malformed saves cannot skip ahead', () => {
  let p = revealNext(recordAnswer(reader(), firstQuestion, 0), 0);
  p = { ...p, notes: { '1.1': 'An omission' } };
  assert.deepEqual(copy(restoreProgress(copy(p))), copy(p));
  for (const value of [-1, 99, 1.5, '4', null]) {
    const bad = restoreProgress({ ...copy(reader()), revealed: { carnival: value }, cursor: { chapter: 4, slide: 99 }, completed: ['confession'] });
    assert.equal(visibleThrough(bad, 0), 0); assert.equal(bad.cursor.chapter, 0); assert.deepEqual(bad.completed, []);
  }
  for (const junk of [null, 'x', { version: 9 }, { version: 1, visited: 'all', reviewPlans: { caseFile: 5 }, notes: null, predictions: 3 }]) assert.deepEqual(restoreProgress(junk).visited, []);
  assert.deepEqual(loadProgress({ getItem: key => key === STORAGE_KEY ? '{oops' : null }).visited, []);
});
test('a completed story restores in full', () => { const p = finished(); assert.deepEqual(restoreProgress(copy(p)), p); });
test('an answer to since-rewritten wording is dropped rather than attached to the new question', () => {
  const p = copy(recordAnswer(reader(), firstQuestion, 0));
  p.itemLog[`scene:${firstQuestion.id}`].revision = 'older';
  assert.deepEqual(restoreProgress(p).itemLog, {});
});
test('evidence phrases are exact Poe excerpts, optional, and collectible only once reached', () => {
  assert.equal(clues.length, 5);
  for (const c of clues) assert.ok(evidence[c.sceneId].quote.includes(c.phrase));
  assert.deepEqual(collectClue(reader(), 'clue1').collectedClues, []);
  const p = collectClue(reach('1.3'), 'clue1');
  assert.deepEqual(p.collectedClues, ['clue1']);
  assert.equal(collectClue(p, 'clue1'), p); assert.equal(collectClue(p, 'clue5'), p);
  assert.deepEqual(restoreProgress({ ...copy(p), collectedClues: ['clue1', 'clue5', 'fake'] }).collectedClues, ['clue1']);
});
test('predictions save once and can be revisited later with the first reading intact', () => {
  assert.equal(activityKeys.length, 6);
  for (const p of predictions) assert.ok(stories.findIndex(s => s.id === p.sceneId) < stories.findIndex(s => s.id === p.revisitSceneId));
  assert.deepEqual(recordPrediction(reader(), '1.3', 'P1-0', '').predictions, {});
  const without = reach('2.3');
  assert.equal(recordPrediction(without, '2.3', 'P1-0', ''), without, 'a revisit needs an original');
  let p = recordPrediction(reach('2.3'), '1.3', 'unsure', 'Keeping it open');
  assert.equal(recordPrediction(p, '1.3', 'P1-0', 'changed'), p);
  assert.equal(recordPrediction(p, '2.3', 'nope', ''), p);
  p = recordPrediction(p, '2.3', 'P1-0', 'Rivalry');
  assert.equal(p.predictions.P1.original!.choiceId, 'unsure'); assert.equal(p.predictions.P1.revisit!.choiceId, 'P1-0');
  assert.deepEqual(restoreProgress(copy(p)).predictions, p.predictions);
});
test('reflections save only offered responses', () => {
  const scene = stories.find(s => s.reflection)!;
  const p = considerSceneContext(reader(), scene.id, scene.reflection!.options[0]);
  assert.deepEqual(p.contextAnswered, [scene.id]);
  assert.deepEqual(considerSceneContext(reader(), scene.id, 'invented').contextAnswered, []);
});
test('chapter status, resume point and milestones follow verified reading', () => {
  const faked = { ...reader(), completed: lesson.sections.map(s => s.id) };
  assert.equal(chapterStatus(faked)[0].current, true); assert.ok(chapterStatus(faked).slice(1).every(s => s.locked));
  const p = finishChapter(reader(), 0);
  assert.equal(resumeChapter(p).id, 'lure');
  assert.equal(milestones(p).find(m => m.id === 'chapter:carnival')!.earned, true);
  assert.equal(milestones(p).filter(m => m.earned).length, 1);
  assert.equal(readingCompletion(finished()), 100);
  assert.ok(chapterStatus(finished()).every(s => s.complete));
});
test('the final interpretation needs a piece of evidence and a developed thought', () => {
  const p = collectClue(reach('1.3'), 'clue1');
  const reflection = 'Montresor wants the reader to believe that his revenge was earned and justified.';
  assert.equal(reflectionReady({ ...p, reflection }), false);
  assert.equal(reflectionReady({ ...p, reflection, reflectionClues: ['clue1'] }), true);
});
