'use client';
import { Check } from 'lucide-react';
import { clues, predictions } from '@/content/lessons/cask-of-amontillado/activities';
import { evidence } from '@/content/lessons/cask-of-amontillado/evidence';
import { lesson, reflectionScenes, stories } from '@/lib/lesson';
import { milestones } from '@/lib/milestones';
import { STORAGE_KEY, freshProgress } from '@/lib/progress';
import { useLesson } from './LessonProvider';
import { PredictionQuote } from './PredictionCard';

export function Notebook() {
  const { progress, ready, update } = useLesson();
  if (!ready) return <p className="notice" role="status">Opening your notebook…</p>;
  const read = stories.filter(s => progress.visited.includes(s.id));
  const terms = [...new Map(read.map(s => [evidence[s.id].term, evidence[s.id].definition]))];
  const noted = stories.filter(s => progress.notes[s.id]?.trim());
  const reflected = reflectionScenes.filter(s => progress.contextAnswered.includes(s.id));
  const predicted = predictions.filter(p => progress.predictions[p.id]?.original);
  const reset = () => {
    if (!window.confirm('Clear everything saved for this lesson on this device? This can’t be undone.')) return;
    localStorage.removeItem(STORAGE_KEY);
    update(p => freshProgress(p.seed));
  };
  return <div className="notebook">
    <section><h2>Evidence <span>{progress.collectedClues.length} of {clues.length}</span></h2>
      <ul className="evidence-list">{clues.map(clue => progress.collectedClues.includes(clue.id)
        ? <li key={clue.id} className="card"><p className="kicker">Chapter {clue.sceneId.split('.')[0]}</p><h3>{clue.title}</h3><blockquote>“{clue.phrase}”</blockquote><p className="small">{clue.interpretation}</p></li>
        : <li key={clue.id} className="card is-empty"><p className="kicker">Chapter {clue.sceneId.split('.')[0]}</p><p className="small">Not collected yet. Look for a marked phrase in Poe’s words.</p></li>)}</ul></section>
    <section><h2>Predictions</h2>{predicted.length ? predicted.map(p => { const record = progress.predictions[p.id]; return <div className="card" key={p.id}><h3>{p.title}</h3><div className="compare"><PredictionQuote definition={p} answer={record.original!} title="First reading" />{record.revisit ? <PredictionQuote definition={p} answer={record.revisit} title="Later reading" /> : <p className="small">Keep reading. The story will bring this question back.</p>}</div></div>; }) : <p className="small">Predictions you save while reading will appear here.</p>}</section>
    <section><h2>Notes and reflections</h2>
      {!noted.length && !reflected.length && <p className="small">Notes you write beside a scene will appear here.</p>}
      {noted.map(s => <div className="card" key={s.id}><h3>{s.title}</h3><p className="preserve">{progress.notes[s.id]}</p></div>)}
      {reflected.map(s => <div className="card" key={s.id}><h3>{s.reflection!.prompt}</h3><p>{progress.contextResponses[s.id]}</p></div>)}</section>
    <section><h2>Terms you’ve met</h2>{terms.length ? <dl className="terms">{terms.map(([term, definition]) => <div key={term}><dt>{term}</dt><dd>{definition}</dd></div>)}</dl> : <p className="small">Terms appear as you read each scene.</p>}</section>
    <section><h2>Milestones</h2><ul className="milestones">{milestones(progress).map(m => <li key={m.id} className={m.earned ? 'is-earned' : ''}><span className="contents-mark">{m.earned ? <Check size={16} strokeWidth={3} aria-label="Earned" /> : `${m.value}/${m.target}`}</span><div><h3>{m.title}</h3><p className="small">{m.criterion}</p></div></li>)}</ul></section>
    <section className="reset"><p className="small">Everything here is saved only in this browser. <a href={lesson.poeSource.url} target="_blank" rel="noreferrer">Read Poe’s original (includes the ending)</a></p><button type="button" className="button-quiet" onClick={reset}>Clear my progress</button></section>
  </div>;
}
