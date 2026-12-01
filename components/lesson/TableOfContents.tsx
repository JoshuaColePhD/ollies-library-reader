'use client';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { LESSON_PATH } from '@/content/lessons/cask-of-amontillado';
import { lesson } from '@/lib/lesson';
import { chapterStatus } from '@/lib/progress';
import { useLesson } from './LessonProvider';

export function TableOfContents() {
  const { progress, ready } = useLesson();
  const status = chapterStatus(progress);
  return <ol className="contents">{lesson.sections.map((section, i) => {
    const s = status[i], locked = i > 0 && (!ready || s.locked), done = ready && s.complete;
    return <li key={section.id} className={locked ? 'is-locked' : ''}>
      <span className="contents-mark">{done ? <Check size={18} strokeWidth={3} aria-label="Complete" /> : section.number}</span>
      <div><h3>{locked ? section.title : <Link href={`${LESSON_PATH}/${section.id}`}>{section.title}</Link>}</h3><p>{section.subtitle}</p></div>
      <span className="contents-status">{done ? 'Complete' : locked ? 'Opens in order' : s.read ? `${s.read} of ${s.total} scenes` : `${s.total} scenes`}</span>
    </li>;
  })}</ol>;
}
