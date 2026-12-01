import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { lesson } from '@/content/lessons/cask-of-amontillado';
import { ChapterReader } from '@/components/lesson/ChapterReader';
import { chapterTracks } from '@/lib/server/tracks';

type Props = { params: Promise<{ chapter: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => lesson.sections.map(section => ({ chapter: section.id }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { chapter } = await params;
  const section = lesson.sections.find(s => s.id === chapter);
  return section ? { title: `${section.title}, ${lesson.title}` } : {};
}

export default async function ChapterPage({ params }: Props) {
  const { chapter } = await params;
  const index = lesson.sections.findIndex(s => s.id === chapter);
  if (index < 0) notFound();
  const section = lesson.sections[index];
  return <>
    <header className="chapter-head"><p className="kicker">Chapter {section.number}</p><h1>{section.title}</h1><p className="hook">{section.hook}</p></header>
    <ChapterReader key={section.id} chapter={index} tracks={chapterTracks(section)} />
  </>;
}
