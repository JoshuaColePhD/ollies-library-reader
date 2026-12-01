'use client';
import { useState } from 'react';
import { activityAtScene, type PredictionDefinition } from '@/content/lessons/cask-of-amontillado/activities';
import { recordPrediction, type PredictionAnswer } from '@/lib/progress';
import { useLesson } from './LessonProvider';

const label = (definition: PredictionDefinition, id: string) => definition.options.find(o => o.id === id)?.label ?? '';
export function PredictionQuote({ definition, answer, title }: { definition: PredictionDefinition; answer: PredictionAnswer; title: string }) {
  return <div className="prediction-answer"><p className="kicker">{title}</p><p><strong>{label(definition, answer.choiceId)}</strong></p>{answer.reason && <p className="small">{answer.reason}</p>}</div>;
}

export function PredictionCard({ sceneId }: { sceneId: string }) {
  const { progress, update } = useLesson();
  const [choice, setChoice] = useState('');
  const [reason, setReason] = useState('');
  const activity = activityAtScene(sceneId);
  if (!activity) return null;
  const { definition, phase } = activity;
  const record = progress.predictions[definition.id];
  if (phase === 'revisit' && !record?.original) return null;
  const saved = record?.[phase];
  return <section className="card">
    <p className="kicker">{phase === 'original' ? 'Make a prediction' : 'Revisit your prediction'} <span>· Optional</span></p>
    <h3>{phase === 'original' ? definition.prompt : definition.revisitPrompt}</h3>
    {phase === 'revisit' && <PredictionQuote definition={definition} answer={record!.original!} title="What you predicted" />}
    {saved
      ? <div role="status"><PredictionQuote definition={definition} answer={saved} title={phase === 'original' ? 'Your prediction' : 'What you think now'} />
        <p className="small">{phase === 'original' ? 'Saved. We’ll come back to this once you’ve read further.' : record!.original!.choiceId === saved.choiceId ? 'You kept your reading, with more evidence behind it.' : 'You revised your reading. That’s what evidence is for.'}</p></div>
      : <>
        <fieldset className="options"><legend className="sr-only">Predictions</legend>{definition.options.map(o => <label key={o.id} className={choice === o.id ? 'is-chosen' : ''}><input type="radio" name={`prediction-${sceneId}`} checked={choice === o.id} onChange={() => setChoice(o.id)} /><span>{o.label}</span></label>)}</fieldset>
        <label className="field"><span>What makes you think so? <small>Optional</small></span><textarea rows={2} maxLength={600} value={reason} onChange={e => setReason(e.target.value)} /></label>
        <button type="button" className="button" disabled={!choice} onClick={() => update(p => recordPrediction(p, sceneId, choice, reason.trim()))}>{phase === 'original' ? 'Save prediction' : 'Save what I think now'}</button>
      </>}
  </section>;
}
