'use client';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { LESSON_PATH } from '@/content/lessons/cask-of-amontillado';
import { clues, predictions } from '@/content/lessons/cask-of-amontillado/activities';
import { lesson } from '@/lib/lesson';
import { collectClue, resumeChapter, storyComplete } from '@/lib/progress';
import { coreKey, reviewUnlock } from '@/lib/recycling';
import { reflectionReady } from '@/lib/reflection';
import { useLesson } from './LessonProvider';
import { PredictionQuote } from './PredictionCard';
import { QuestionCard } from './QuestionCard';
import { ReviewSet } from './ReviewSet';

const closing = lesson.sections.filter(s => s.reviewAfterStory).flatMap(s => s.slides);

// Contents mount only once opened, so a review is never marked as started by accident.
function Fold({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <details className="fold" open={open} onToggle={e => setOpen(e.currentTarget.open)}><summary>{title} <span>{note}</span></summary>{open && <div>{children}</div>}</details>;
}

export function AfterStory() {
  const { progress, ready, update, openOllie } = useLesson();
  const [now, setNow] = useState(0);
  const [checked, setChecked] = useState(false);
  useEffect(() => setNow(Date.now()), []);
  if (!ready) return <p className="notice" role="status">Finding your place…</p>;
  if (!storyComplete(progress)) {
    const chapter = resumeChapter(progress);
    return <div className="notice"><h2>Finish the story first</h2><p>This page looks back on the whole story, ending included.</p><Link className="button" href={`${LESSON_PATH}/${chapter.id}`}>Continue with {chapter.title}</Link></div>;
  }
  const predicted = predictions.filter(p => progress.predictions[p.id]?.original);
  const collected = clues.filter(c => progress.collectedClues.includes(c.id));
  const conceptFor = (clueId: string) => lesson.clueMatch.pairs.find(p => p.clueId === clueId)!.concept;
  const choose = (id: string, on: boolean) => update(p => { const q = on ? collectClue(p, id) : p; return { ...q, reflectionSaved: false, reflectionClues: on ? [...new Set([...q.reflectionClues, id])] : q.reflectionClues.filter(c => c !== id) }; });
  return <div className="after">
    <section className="card essential"><p className="kicker">The question we started with</p><h2>{lesson.essentialQuestion}</h2></section>
    {predicted.length > 0 && <section><h2>How your reading changed</h2>{predicted.map(p => { const record = progress.predictions[p.id]; return <div className="card" key={p.id}><h3>{p.title}</h3><div className="compare"><PredictionQuote definition={p} answer={record.original!} title="First reading" />{record.revisit && <PredictionQuote definition={p} answer={record.revisit} title="Later reading" />}</div></div>; })}</section>}
    <section className="card">
      <p className="kicker">Your interpretation <span>· Optional</span></p>
      <h2>{lesson.reflection.prompt}</h2>
      <p className="small">{lesson.reflection.length} · {lesson.reflection.requirement}</p>
      <fieldset className="options"><legend>Choose evidence</legend>{clues.map(c => <label key={c.id} className={progress.reflectionClues.includes(c.id) ? 'is-chosen' : ''}><input type="checkbox" checked={progress.reflectionClues.includes(c.id)} onChange={e => choose(c.id, e.target.checked)} /><span><small>Chapter {c.sceneId.split('.')[0]} · {c.title}</small><br />“{c.phrase}”</span></label>)}</fieldset>
      <label className="field"><span>Your two or three sentences</span><textarea rows={6} maxLength={6000} value={progress.reflection} placeholder={lesson.reflection.starter} onChange={e => { const value = e.target.value; update(p => ({ ...p, reflection: value, reflectionSaved: false })); }} /></label>
      <div className="row"><button type="button" className="button" disabled={!reflectionReady(progress) || progress.reflectionSaved} onClick={() => update(p => ({ ...p, reflectionSaved: true }))}>{progress.reflectionSaved ? 'Saved' : 'Save interpretation'}</button>
        <button type="button" className="button-quiet" onClick={() => openOllie({ sceneId: closing.at(-1)!.id, message: 'How could I start thinking about what Montresor wants us to believe?' })}>Think it through with Ollie</button></div>
      <p className="small" role="status">{progress.reflectionSaved ? 'Your interpretation is saved on this device.' : 'Choose at least one piece of evidence and write a couple of sentences. Your draft is kept as you type.'}</p>
    </section>
    <section><h2>Look back</h2>
      <Fold title="Revisit the ending" note={`${closing.length} questions`}>{closing.map(s => <QuestionCard key={s.id} id={s.questionId} instance={coreKey(s.questionId)} label={s.title} />)}</Fold>
      <Fold title="Match your evidence" note={`${collected.length} collected`}>
        <p>{lesson.clueMatch.prompt}</p>
        {collected.length ? <><div className="match">{collected.map(c => <label key={c.id}><span>“{c.phrase}”</span><select value={progress.clueMatches[c.id] ?? ''} onChange={e => { const value = e.target.value; setChecked(false); update(p => ({ ...p, clueMatches: { ...p.clueMatches, [c.id]: value } })); }}><option value="">Choose an idea</option>{Object.entries(lesson.concepts).map(([id, concept]) => <option key={id} value={id}>{concept.name}</option>)}</select>{checked && <small>{progress.clueMatches[c.id] === conceptFor(c.id) ? 'That connection fits.' : `Consider ${lesson.concepts[conceptFor(c.id)].name.toLowerCase()}.`}</small>}</label>)}</div><button type="button" className="button-quiet" onClick={() => setChecked(true)}>Check connections</button></> : <p className="small">Collect a piece of evidence to begin.</p>}
      </Fold>
      <Fold title="Open the Case File" note={`${lesson.caseFile.length} questions`}><ReviewSet reviewKey="caseFile" label="Case File" /></Fold>
      {(['day1', 'day7'] as const).map(key => { const unlock = reviewUnlock(progress.completedAt, key); const open = !!unlock && now >= unlock; return <Fold key={key} title={key === 'day1' ? 'Return on the next school day' : 'Return a week later'} note={open ? `${lesson.revisits[key].size} questions` : unlock ? `Opens ${new Date(unlock).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}>{open ? <ReviewSet reviewKey={key} label="Return" /> : <p className="small">A short return helps ideas last. This one opens on the date shown.</p>}</Fold>; })}
    </section>
  </div>;
}
