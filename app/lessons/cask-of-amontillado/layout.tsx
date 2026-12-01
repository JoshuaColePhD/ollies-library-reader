import type { Metadata } from 'next';
import { entry, lesson } from '@/content/lessons/cask-of-amontillado';
import { ChapterStepper } from '@/components/lesson/ChapterStepper';
import { LessonProvider } from '@/components/lesson/LessonProvider';
import { OlliePanel } from '@/components/lesson/OlliePanel';
import './lesson.css';

export const metadata: Metadata = { title: lesson.title, description: `${lesson.subtitle}. ${entry.description}` };

export default function LessonLayout({ children }: { children: React.ReactNode }) {
  return <LessonProvider><ChapterStepper /><main id="main" className="lesson">{children}</main><OlliePanel /></LessonProvider>;
}
