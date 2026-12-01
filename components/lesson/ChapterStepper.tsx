'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Check, NotebookPen } from 'lucide-react';
import { LESSON_PATH } from '@/content/lessons/cask-of-amontillado';
import { lesson } from '@/lib/lesson';
import { chapterStatus, resumeChapter, storyComplete } from '@/lib/progress';
import { Ollie } from '../Ollie';
import { useLesson } from './LessonProvider';

export function ChapterStepper() {
  const { progress, ready, activeScene, openOllie, storageIssue } = useLesson();
  const path = usePathname();
  const list = useRef<HTMLOListElement>(null);
  const status = chapterStatus(progress);
  const finished = ready && storyComplete(progress);
  useEffect(() => {
    const current = list.current?.querySelector<HTMLElement>('[aria-current]');
    if (current && list.current) list.current.scrollLeft = current.offsetLeft - 24;
  }, [path, ready]);
  const steps = [
    ...lesson.sections.map((section, i) => ({ href: `${LESSON_PATH}/${section.id}`, mark: String(section.number), title: section.title, complete: ready && status[i].complete, locked: i > 0 && (!ready || status[i].locked) })),
    { href: `${LESSON_PATH}/after-the-story`, mark: '6', title: 'After the story', complete: ready && progress.reflectionSaved, locked: !finished },
  ];
  const resume = resumeChapter(progress);
  const scene = activeScene || resume.slides[Math.min(progress.cursor.slide, resume.slides.length - 1)].id;
  return <div className="lesson-bar">
    <div className="lesson-bar-inner">
      <nav aria-label="Chapters">
        <ol className="stepper" ref={list}>{steps.map(step => {
          const inner = <><span className="step-mark">{step.complete ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : step.mark}</span><span className="step-title">{step.title}</span>{step.complete && <span className="sr-only"> (complete)</span>}</>;
          return <li key={step.href}>{step.locked
            ? <span className="step step-locked">{inner}<span className="sr-only"> (opens later)</span></span>
            : <Link className={`step${step.complete ? ' step-done' : ''}`} href={step.href} aria-current={path === step.href ? 'page' : undefined}>{inner}</Link>}</li>;
        })}</ol>
      </nav>
      <div className="lesson-tools">
        <Link href={`${LESSON_PATH}/notebook`} className="tool" aria-current={path.endsWith('/notebook') ? 'page' : undefined}><NotebookPen size={18} aria-hidden="true" /><span>Notebook</span></Link>
        <button type="button" className="tool" onClick={() => openOllie({ sceneId: scene })}><Ollie size={24} /><span>Ask Ollie</span></button>
      </div>
    </div>
    {storageIssue && <p className="storage-note" role="status">This browser isn’t saving your place. You can keep reading, but progress may be lost when you leave.</p>}
  </div>;
}
