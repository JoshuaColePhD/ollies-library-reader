import Image from 'next/image';
import Link from 'next/link';
import { library } from '@/content/library';
import { Ollie } from '@/components/Ollie';
import { ResumeButton } from '@/components/ResumeButton';

export default function Home() {
  return <main id="main" className="home">
    <h1>Read slowly. Look twice.</h1>
    <div className="shelf">{library.map(entry => <article className="feature" key={entry.id}>
      <Link href={entry.href} className="feature-cover" tabIndex={-1} aria-hidden="true"><Image src={entry.cover} alt="" width={1448} height={1086} sizes="(max-width: 900px) 100vw, 640px" priority /></Link>
      <div className="feature-text">
        <h2><Link href={entry.href}>{entry.title}</Link></h2>
        <p className="feature-source">from <cite>{entry.original}</cite> by {entry.author}</p>
        <p>{entry.description}</p>
        <p className="feature-facts">{entry.chapters} chapters, about {entry.estimatedMinutes} minutes</p>
        <ResumeButton />
      </div>
    </article>)}</div>
    <section className="about" aria-labelledby="about">
      <Ollie size={104} greeting />
      <div><h2 id="about">About Ollie’s Library</h2>
        <p>Ollie’s Library retells classic stories in clear, illustrated chapters and keeps the author’s own words beside them. You can listen as you read, gather evidence, and change your mind as the story unfolds.</p>
        <p>Ollie is the otter who reads along with you. Ask about a word, a line, or a hunch. There are no accounts and no grades, and your place is saved in this browser.</p></div>
    </section>
  </main>;
}
