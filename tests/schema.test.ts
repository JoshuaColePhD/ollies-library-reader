import test from 'node:test';
import assert from 'node:assert/strict';
import raw from '../content/lessons/cask-of-amontillado/lesson.json';
import { validateLesson } from '../content/schema';
import { library } from '../content/library';

const copy = () => structuredClone(raw) as any;
test('the shelf holds the one published lesson', () => { assert.deepEqual(library.map(e => e.href), ['/lessons/cask-of-amontillado']); assert.equal(library[0].chapters, 5); });
test('the validator accepts the lesson and rejects broken references', () => {
  assert.doesNotThrow(() => validateLesson(copy()));
  for (const damage of [
    (l: any) => { l.sections[0].slides[0].questionId = 'missing'; },
    (l: any) => { l.sections[0].slides[0].takeaways.pop(); },
    (l: any) => { l.sections[0].slides[2].clue.text = 'not in Poe'; },
    (l: any) => { l.sections[1].slides[0].id = '1.1'; },
    (l: any) => { l.items['1.1-UN-a'].options[1].correct = true; },
    (l: any) => { delete l.sections; },
  ]) { const l = copy(); damage(l); assert.throws(() => validateLesson(l), /Invalid lesson/); }
  assert.throws(() => validateLesson(null));
});
