'use client';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { ArrowDown, ArrowRight, Check } from 'lucide-react';
import { LESSON_PATH } from '@/content/lessons/cask-of-amontillado';
import { lesson } from '@/lib/lesson';
import { canComplete, chapterStatus, sceneQuestionsComplete } from '@/lib/progress';
import { revealNext, unlockedChapter, visibleThrough } from '@/lib/reading';
import type { PlayableTrack } from '@/lib/narration';
import { useLesson } from './LessonProvider';
import { PracticeCard } from './PracticeCard';
import { QuestionCard } from './QuestionCard';
import { ReviewSet } from './ReviewSet';
import { Scene } from './Scene';
import { useListening } from './useListening';

export function ChapterReader({ chapter, tracks }: { chapter: number; tracks: Record<string, PlayableTrack> }) {
  const { progress, ready, update, setActiveScene } = useLesson();
  const listening = useListening(tracks);
  const section = lesson.sections[chapter];
  const next = lesson.sections[chapter + 1];
  const locked = ready && chapter > unlockedChapter(progress);
  const through = ready ? visibleThrough(progress, chapter) : 0;
  const complete = ready && canComplete(progress, chapter);
  const focusNext = useRef<string | null>(null);

  // The scene nearest the top of the window is the one Ollie talks about.
  useEffect(() => {
    if (locked) return;
    setActiveScene(section.slides[0].id);
    const observer = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) setActiveScene((e.target as HTMLElement).dataset.scene!);
    }, { rootMargin: '-20% 0px -65% 0px' });
    document.querySelectorAll('[data-scene]').forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [locked, through, section, setActiveScene]);
  useEffect(() => () => setActiveScene(''), [setActiveScene]);
  useEffect(() => {
    if (!focusNext.current) return;
    const id = focusNext.current; focusNext.current = null;
    const heading = document.getElementById(id);
    heading?.focus({ preventScroll: true });
    (heading?.closest('.scene') ?? heading)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [through, complete]);

  if (locked) {
    const open = lesson.sections[unlockedChapter(progress)];
    return <div className="notice"><h2>This chapter comes a little later</h2><p>Finish the chapters before it so nothing is given away.</p><Link className="button" href={`${LESSON_PATH}/${open.id}`}>Go to {open.title} <ArrowRight size={18} aria-hidden="true" /></Link></div>;
  }
  // Later chapters wait for saved progress, so a static page never shows them early.
  if (!ready && chapter > 0) return <p className="notice" role="status">Finding your place…</p>;

  const advance = (index: number) => {
    focusNext.current = index < section.slides.length - 1 ? `title-${section.slides[index + 1].id}` : 'chapter-end';
    update(p => revealNext(p, chapter));
  };
  const frontier = section.slides[through];
  const answered = sceneQuestionsComplete(progress, frontier.id);
  return <>
    {section.warmup && <details className="warmup"><summary>Warm up with one question from the last chapter <span>Optional</span></summary><QuestionCard id={section.warmup} instance={`warmup:${section.id}:${section.warmup}`} label="Warm-up" /></details>}
    {section.slides.slice(0, through + 1).map((scene, i) => <Scene key={scene.id} scene={scene} listening={listening} first={i === 0} />)}
    {!complete && <div className="advance">
      <button type="button" className="button button-large" disabled={!ready || !answered} aria-describedby={answered ? undefined : 'advance-note'} onClick={() => advance(through)}>{through < section.slides.length - 1 ? <>Continue to the next scene <ArrowDown size={18} aria-hidden="true" /></> : 'Finish the chapter'}</button>
      {!answered && <p className="small" id="advance-note">Answer the check above to continue. Any answer moves you on.</p>}
    </div>}
    {complete && <section className="chapter-end" aria-labelledby="chapter-end">
      <p className="kicker"><Check size={16} strokeWidth={3} aria-hidden="true" /> Chapter {section.number} complete</p>
      <h2 id="chapter-end" tabIndex={-1}>{section.seal.title}</h2>
      {section.seal.teaser && <p className="teaser">{section.seal.teaser}</p>}
      <div className="row"><Link className="button button-large" href={next ? `${LESSON_PATH}/${next.id}` : `${LESSON_PATH}/after-the-story`}>{next ? `Read ${next.title}` : 'After the story'} <ArrowRight size={18} aria-hidden="true" /></Link></div>
      <div className="chapter-practice">
        <h3 className="section-title">Practice, if you’d like to linger</h3>
        <ReviewSet reviewKey={`seal:${section.id}`} label="Quick review" />
        <PracticeCard chapterId={section.id} />
        <div className="deeper"><div><p className="kicker">Explore</p><p>{section.deeper.explore}</p></div><div><p className="kicker">Read it as an argument</p><p>{section.deeper.apLens}</p></div></div>
      </div>
      <p className="small">{chapterStatus(progress).filter(s => s.complete).length} of {lesson.sections.length} chapters complete</p>
    </section>}
  </>;
}
