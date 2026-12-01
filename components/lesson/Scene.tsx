'use client';
import Image from 'next/image';
import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { clues } from '@/content/lessons/cask-of-amontillado/activities';
import { illustration } from '@/content/lessons/cask-of-amontillado';
import { lesson, sceneCheckRequired, type StorySlide } from '@/lib/lesson';
import { narrationBlocks } from '@/lib/narration';
import { collectClue } from '@/lib/progress';
import { coreKey } from '@/lib/recycling';
import { useLesson } from './LessonProvider';
import { ListenControl } from './ListenControl';
import { PassageText } from './PassageText';
import { PredictionCard } from './PredictionCard';
import { QuestionCard } from './QuestionCard';
import { ReflectionCard } from './ReflectionCard';
import type { Listening } from './useListening';

export function Scene({ scene, listening, first }: { scene: StorySlide; listening: Listening; first: boolean }) {
  const { progress, ready, update, openOllie } = useLesson();
  const [inspecting, setInspecting] = useState(false);
  const clue = clues.find(c => c.sceneId === scene.id);
  const collected = !!clue && progress.collectedClues.includes(clue.id);
  const words = listening.tracks[scene.id]?.words;
  // Character offsets into the narrated text, so each block knows its own word cues.
  let cursor = scene.title.length + 3;
  const blocks = narrationBlocks(scene).map(text => { const offset = cursor; cursor += text.length + 2; return { text, offset }; });
  const poeCount = scene.poe.length + (scene.supplementalPoe?.length ?? 0);
  const poe = blocks.slice(-poeCount), retelling = blocks.slice(0, -poeCount);
  const lead = scene.introduction ? retelling.shift() : undefined;
  const inText = (term: string) => blocks.some(b => b.text.toLowerCase().includes(term.toLowerCase()));
  const termsBeside = scene.glosses.filter(term => !inText(term));
  // Define each term once: in the retelling if it appears there, otherwise in Poe.
  const firstBlock = (term: string) => blocks.find(b => b.text.toLowerCase().includes(term.toLowerCase()));
  const glossesFor = (block: { offset: number }) => scene.glosses.filter(term => firstBlock(term)?.offset === block.offset);
  return <article className="scene" id={`scene-${scene.id}`} data-scene={scene.id} aria-labelledby={`title-${scene.id}`}>
    <figure className="plate"><Image src={illustration(scene.art)} alt={scene.artAlt} width={1448} height={1086} sizes="(max-width: 1100px) 100vw, 1040px" priority={first} /></figure>
    <header className="scene-head">
      <div><p className="kicker">Scene {scene.id}{scene.narrativeLabel && <span> · {scene.narrativeLabel}</span>}</p>
        <h2 id={`title-${scene.id}`} tabIndex={-1}><PassageText text={scene.title} offset={0} words={words} /></h2></div>
      <ListenControl id={scene.id} listening={listening} what={scene.title} />
    </header>
    <div className="scene-body" data-passage={scene.id}>
      <div className="prose">
        {lead && <p className="lead"><PassageText {...lead} words={words} glosses={glossesFor(lead)} /></p>}
        {retelling.map(block => <p key={block.offset}><PassageText {...block} words={words} glosses={glossesFor(block)} /></p>)}
      </div>
      <aside className="poe" aria-label="Poe’s original wording">
        <p className="kicker">In Poe’s words</p>
        {poe.map(block => <blockquote key={block.offset}><PassageText {...block} words={words} glosses={glossesFor(block)} clue={clue && block.text.includes(clue.phrase) ? { phrase: clue.phrase, title: clue.title, collected, onInspect: () => setInspecting(v => !v) } : undefined} /></blockquote>)}
        {clue && !inspecting && <p className="small">{collected ? 'Evidence collected.' : 'One phrase here is worth keeping. Select it to look closer.'}</p>}
        {clue && inspecting && <section className="evidence" aria-label={`Evidence: ${clue.title}`}>
          <h3>{clue.title}</h3>
          <p>{clue.interpretation}</p>
          <div className="row">
            <button type="button" className="button" disabled={collected || !ready} onClick={() => update(p => collectClue(p, clue.id))}>{collected ? 'Collected' : 'Collect evidence'}</button>
            <button type="button" className="button-quiet" onClick={() => setInspecting(false)}>Close</button>
          </div>
          <span className="sr-only" role="status">{collected ? 'Saved in your notebook.' : ''}</span>
        </section>}
      </aside>
    </div>
    {termsBeside.length > 0 && <dl className="terms">{termsBeside.map(term => <div key={term}><dt>{term}</dt><dd>{lesson.glossary[term]}</dd></div>)}</dl>}
    <section className="recap" aria-label="Recap"><p className="kicker">In brief</p><ul>{scene.takeaways.map(t => <li key={t}>{t}</li>)}</ul></section>
    <div className="scene-work">
      {sceneCheckRequired(scene.id) && <QuestionCard id={scene.questionId} instance={coreKey(scene.questionId)} label="Check your understanding">
        <ListenControl id={scene.questionId} listening={listening} what="the question" compact />
        <button type="button" className="button-quiet" onClick={() => openOllie({ sceneId: scene.id, message: 'Can you give me a hint about what to notice here?' })}>Ask for a hint</button>
      </QuestionCard>}
      <ReflectionCard scene={scene} />
      <PredictionCard sceneId={scene.id} />
      <div className="scene-tools">
        <button type="button" className="button-quiet" onClick={() => openOllie({ sceneId: scene.id })}><MessageCircle size={17} aria-hidden="true" /> Ask Ollie about this scene</button>
        <details className="note"><summary>{progress.notes[scene.id] ? 'Your note' : 'Add a note'}</summary><label className="field"><span className="sr-only">Note on {scene.title}</span><textarea rows={3} maxLength={3000} value={progress.notes[scene.id] ?? ''} onChange={e => { const value = e.target.value; update(p => ({ ...p, notes: { ...p.notes, [scene.id]: value } })); }} placeholder="A detail, a question, a possible interpretation…" /></label></details>
      </div>
    </div>
  </article>;
}
