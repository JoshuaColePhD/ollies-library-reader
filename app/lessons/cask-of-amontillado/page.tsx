import Image from 'next/image';
import { entry, lesson } from '@/content/lessons/cask-of-amontillado';
import { ResumeButton } from '@/components/ResumeButton';
import { TableOfContents } from '@/components/lesson/TableOfContents';

export default function LessonPage() {
  const opening = lesson.sections[0].slides[0];
  return <div className="overview">
    <header className="overview-head">
      <div><h1>{lesson.title}</h1><p className="subtitle">{lesson.subtitle}</p>
        <p>{opening.introduction}</p>
        <p className="feature-facts">{entry.chapters} chapters, about {entry.estimatedMinutes} minutes. {lesson.targetAudience}.</p>
        <ResumeButton /></div>
      <figure className="plate"><Image src={entry.cover} alt={entry.coverAlt} width={1448} height={1086} sizes="(max-width: 900px) 100vw, 520px" priority /></figure>
    </header>
    <section className="overview-question"><p className="kicker">A question to carry with you</p><h2>{lesson.essentialQuestion}</h2></section>
    <section><h2 className="section-title">Contents</h2><TableOfContents /></section>
    <section><h2 className="section-title">What you’ll practice</h2><ul className="objectives">{lesson.learningObjectives.map(o => <li key={o}>{o}</li>)}</ul>
      <p className="small">Excerpts follow <a href={lesson.poeSource.url} target="_blank" rel="noreferrer">{lesson.poeSource.label}</a>.</p></section>
  </div>;
}
