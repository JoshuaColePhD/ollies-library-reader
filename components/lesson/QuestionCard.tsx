'use client';
import { useEffect, useId, useState } from 'react';
import { Check } from 'lucide-react';
import { lesson } from '@/lib/lesson';
import { answerKey, itemPrompt, validAnswer, type ItemAnswer } from '@/lib/items';
import { optionOrder, recordItem } from '@/lib/progress';
import { useLesson } from './LessonProvider';
import type { ReactNode } from 'react';

const formatLabel = { mc: 'Choose one', pick_poe: 'Choose a line from Poe', odd_one_out: 'Find the odd one out', fill: 'Complete the sentence', tf: 'True or false', match: 'Match the pairs' } as const;

export function QuestionCard({ id, instance, label, children }: { id: string; instance: string; label: string; children?: ReactNode }) {
  const { progress, ready, update } = useLesson();
  const item = lesson.items[id];
  const event = progress.itemLog[instance];
  const heading = useId();
  const [selected, setSelected] = useState<ItemAnswer>();
  const complete = event?.answer !== undefined;
  const answer = complete ? event.answer : selected;
  useEffect(() => { if (ready) update(p => recordItem(p, instance, id)); }, [ready, instance, id, update]);
  const options = item.format === 'tf' ? [{ text: 'True', value: true }, { text: 'False', value: false }]
    : 'options' in item ? optionOrder(instance, item.options.length, progress.seed).map(i => ({ text: item.options[i].text, value: item.options[i].text })) : [];
  const pairs = item.format === 'match' && answer && typeof answer === 'object' ? answer : {};
  return <section className="card question" aria-labelledby={heading}>
    <p className="kicker">{label} <span>· {formatLabel[item.format]}</span></p>
    <h3 id={heading}>{itemPrompt(item)}</h3>
    {item.format === 'match'
      ? <div className="match">{item.pairs.map(pair => <label key={pair.left}><span>{pair.left}</span>
        <select disabled={complete} value={pairs[pair.left] ?? ''} onChange={e => setSelected({ ...Object.fromEntries(Object.entries(pairs).filter(([, right]) => right !== e.target.value)), ...(e.target.value ? { [pair.left]: e.target.value } : {}) })}>
          <option value="">Choose a partner</option>
          {optionOrder(instance, item.pairs.length, progress.seed).map(i => <option key={i}>{item.pairs[i].right}</option>)}
        </select></label>)}</div>
      : <fieldset className="options" disabled={complete}><legend className="sr-only">Answers</legend>{options.map(option => <label key={option.text} className={answer === option.value ? 'is-chosen' : ''}>
        <input type="radio" name={`${heading}-answer`} checked={answer === option.value} onChange={() => setSelected(option.value)} /><span>{option.text}</span>
        {complete && option.text === answerKey(item) && <Check size={18} aria-label="Best answer" />}
      </label>)}</fieldset>}
    {complete
      ? <div className={`feedback${event.correct ? ' is-right' : ''}`} role="status">
        <p><strong>{event.correct ? 'That reading fits.' : 'Here’s the connection.'}</strong> {item.feedback || item.explanation}</p>
        {!event.correct && <p><strong>{item.format === 'match' ? 'Pairs' : 'Answer'}:</strong> {answerKey(item)}</p>}
        {item.term && <p className="small"><strong>{lesson.concepts[item.term].name}.</strong> {lesson.concepts[item.term].definition}</p>}
      </div>
      : <div className="row"><button type="button" className="button" disabled={!validAnswer(item, selected)} onClick={() => { if (validAnswer(item, selected)) update(p => recordItem(p, instance, id, selected)); }}>Check answer</button>{children}</div>}
  </section>;
}
