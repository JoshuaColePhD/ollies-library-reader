'use client';
import { useState } from 'react';
import type { StorySlide } from '@/lib/lesson';
import { considerSceneContext } from '@/lib/progress';
import { useLesson } from './LessonProvider';

export function ReflectionCard({ scene }: { scene: StorySlide }) {
  const { progress, update } = useLesson();
  const [choice, setChoice] = useState('');
  if (!scene.reflection) return null;
  const saved = progress.contextAnswered.includes(scene.id) ? progress.contextResponses[scene.id] : undefined;
  return <section className="card">
    <p className="kicker">Your perspective <span>· Optional, no right answer</span></p>
    <h3>{scene.reflection.prompt}</h3>
    <fieldset className="options" disabled={!!saved}><legend className="sr-only">Responses</legend>{scene.reflection.options.map(o => <label key={o} className={(saved ?? choice) === o ? 'is-chosen' : ''}><input type="radio" name={`reflection-${scene.id}`} checked={(saved ?? choice) === o} onChange={() => setChoice(o)} /><span>{o}</span></label>)}</fieldset>
    {saved ? <p className="small" role="status">Saved in your notebook.</p> : <button type="button" className="button-quiet" disabled={!choice} onClick={() => update(p => considerSceneContext(p, scene.id, choice))}>Save response</button>}
  </section>;
}
