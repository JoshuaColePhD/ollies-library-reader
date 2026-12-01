'use client';
import { useState } from 'react';
import { practiceActivities } from '@/content/lessons/cask-of-amontillado/practice';
import { evidence } from '@/content/lessons/cask-of-amontillado/evidence';
import { savePractice, type PracticeInput } from '@/lib/practice';
import { stories } from '@/lib/lesson';
import { useLesson } from './LessonProvider';

/** Chapter practice: choose evidence for a claim and explain it, with one revision. */
export function PracticeCard({ chapterId }: { chapterId: string }) {
  const { progress, update, openOllie } = useLesson();
  const activity = practiceActivities.find(a => a.chapterId === chapterId)!;
  const record = progress.practice.records[activity.id];
  const responses = record?.responses ?? [];
  const last = responses.at(-1);
  const draft = record?.draft;
  const ids = draft?.evidenceSceneIds ?? [];
  const text = draft?.explanation ?? '';
  const need = activity.minEvidence ?? 1;
  const [revising, setRevising] = useState(false);
  const write = (patch: { ids?: string[]; text?: string }) => update(p => {
    const current = p.practice.records[activity.id] ?? { responses: [] };
    const nextIds = patch.ids ?? current.draft?.evidenceSceneIds ?? [];
    return { ...p, practice: { ...p.practice, records: { ...p.practice.records, [activity.id]: { ...current, draft: { evidenceSceneId: nextIds[0] ?? '', evidenceSceneIds: nextIds, explanation: patch.text ?? current.draft?.explanation ?? '' } } } } };
  });
  const input: PracticeInput = { activityId: activity.id, ...(ids[0] ? { evidenceSceneId: ids[0], evidenceSceneIds: ids } : {}), explanation: text };
  const chapters = new Set(ids.map(id => id.split('.')[0])).size;
  const complete = ids.length >= need && (need === 1 || chapters >= 2) && !!text.trim();
  const editing = !last || revising;
  return <section className="card practice">
    <p className="kicker">Chapter practice <span>· Optional, ungraded</span></p>
    <h3>{activity.claim}</h3>
    {responses.map((r, i) => <div className="practice-saved" key={r.savedAt}><p className="kicker">{i ? 'Your revision' : 'Your response'}</p>
      {(r.evidenceSceneIds ?? [r.evidenceSceneId]).map(id => <blockquote key={id}>“{evidence[id].quote}”</blockquote>)}<p className="preserve">{r.explanation}</p></div>)}
    {editing ? <>
      <p className="small">{activity.focus}</p>
      <fieldset className="options"><legend>{need > 1 ? 'Choose at least two lines from different chapters' : 'Choose your evidence'}</legend>{activity.evidenceSceneIds.map(id => <label key={id} className={ids.includes(id) ? 'is-chosen' : ''}>
        <input type="checkbox" checked={ids.includes(id)} onChange={e => write({ ids: e.target.checked ? [...ids, id] : ids.filter(x => x !== id) })} />
        <span><small>{stories.find(s => s.id === id)!.title}, scene {id}</small><br />“{evidence[id].quote}”</span></label>)}</fieldset>
      <label className="field"><span>Explain how it supports the claim</span><textarea rows={4} maxLength={800} value={text} onChange={e => write({ text: e.target.value })} /></label>
      <details><summary>One way to approach it</summary><p className="small">{activity.example}</p></details>
      <div className="row">
        <button type="button" className="button" disabled={!complete} onClick={() => { update(p => ({ ...p, practice: savePractice(p.practice, input, activity.unlockSceneId) })); setRevising(false); }}>{last ? 'Save revision' : 'Save response'}</button>
        <button type="button" className="button-quiet" onClick={() => openOllie({ sceneId: activity.unlockSceneId, practice: input, message: text.trim() ? 'What is one thing I could improve in my practice response?' : 'How could I start this practice response?' })}>Talk it through with Ollie</button>
      </div>
    </> : responses.length < 2 && <button type="button" className="button-quiet" onClick={() => { write({ ids: last!.evidenceSceneIds ?? [last!.evidenceSceneId], text: last!.explanation }); setRevising(true); }}>Revise once</button>}
  </section>;
}
