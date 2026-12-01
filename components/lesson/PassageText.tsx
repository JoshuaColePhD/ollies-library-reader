'use client';
import { Fragment, useState, type ReactNode } from 'react';
import { lesson } from '@/lib/lesson';
import { spokenFragments, type WordCue } from '@/lib/narration';

type Clue = { phrase: string; title: string; collected: boolean; onInspect: () => void };
type Props = { text: string; offset: number; words?: WordCue[]; glosses?: string[]; clue?: Clue };

function Gloss({ term, children }: { term: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className="gloss" aria-expanded={open} onClick={() => setOpen(v => !v)}>{children}</button>{open && <span className="gloss-note" role="note">{lesson.glossary[term]}</span>}</>;
}

/** Passage text with measured word cues, tappable definitions and collectible phrases. */
export function PassageText({ text, offset, words = [], glosses = [], clue }: Props) {
  const paint = (part: string, at: number) => spokenFragments(part, offset + at, words.filter(w => w.start >= offset + at && w.end <= offset + at + part.length))
    .map((f, i) => f.id ? <span key={i} data-word={f.id}>{f.text}</span> : <Fragment key={i}>{f.text}</Fragment>);
  const marks = [
    ...glosses.map(term => ({ term, index: text.toLowerCase().indexOf(term.toLowerCase()), length: term.length, clue: false })),
    ...(clue ? [{ term: clue.phrase, index: text.indexOf(clue.phrase), length: clue.phrase.length, clue: true }] : []),
  ].filter(m => m.index >= 0).sort((a, b) => a.index - b.index || Number(b.clue) - Number(a.clue));
  const out: ReactNode[] = [];
  let cursor = 0;
  for (const mark of marks) {
    if (mark.index < cursor) continue;
    out.push(<Fragment key={cursor}>{paint(text.slice(cursor, mark.index), cursor)}</Fragment>);
    const inner = paint(text.slice(mark.index, mark.index + mark.length), mark.index);
    out.push(mark.clue
      ? <button type="button" key={`m${mark.index}`} className={`clue-phrase${clue!.collected ? ' is-collected' : ''}`} onClick={clue!.onInspect}><span className="sr-only">{clue!.collected ? 'Collected evidence: ' : 'Evidence to collect: '}</span>{inner}</button>
      : <Gloss key={`m${mark.index}`} term={mark.term}>{inner}</Gloss>);
    cursor = mark.index + mark.length;
  }
  out.push(<Fragment key={cursor}>{paint(text.slice(cursor), cursor)}</Fragment>);
  return <>{out}</>;
}
