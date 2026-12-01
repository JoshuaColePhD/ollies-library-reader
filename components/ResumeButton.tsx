'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { LESSON_PATH } from '@/content/lessons/cask-of-amontillado';
import { loadProgress, readingCompletion, resumeChapter, storyComplete, type Progress } from '@/lib/progress';

/** Reads saved progress on its own so the library home stays a plain static page. */
export function ResumeButton() {
  const [progress, setProgress] = useState<Progress | null>(null);
  useEffect(() => { try { setProgress(loadProgress(localStorage)); } catch { /* Storage is unavailable: offer a fresh start. */ } }, []);
  const started = !!progress?.started;
  const done = !!progress && storyComplete(progress);
  const chapter = progress && started ? resumeChapter(progress) : null;
  const percent = progress ? readingCompletion(progress) : 0;
  const href = done ? `${LESSON_PATH}/after-the-story` : chapter ? `${LESSON_PATH}/${chapter.id}` : `${LESSON_PATH}/carnival`;
  return <div className="resume">
    <Link className="button" href={href}>{done ? 'Return to your reading' : started ? 'Continue' : 'Start reading'} <ArrowRight size={18} aria-hidden="true" /></Link>
    {started && <div className="resume-status">
      <span>{done ? 'Story complete' : `Chapter ${chapter!.number}, ${chapter!.title} · ${percent}% read`}</span>
      <progress max={100} value={percent} aria-label="Story read">{percent}%</progress>
    </div>}
  </div>;
}
