'use client';
import { useEffect, useState } from 'react';
import { beginReview } from '@/lib/progress';
import { answered } from '@/lib/recycling';
import type { ReviewKey } from '@/lib/items';
import { useLesson } from './LessonProvider';
import { QuestionCard } from './QuestionCard';

/** A short, optional set of questions shown one at a time. */
export function ReviewSet({ reviewKey, label }: { reviewKey: ReviewKey; label: string }) {
  const { progress, update } = useLesson();
  const plan = progress.reviewPlans[reviewKey];
  const key = (id: string) => `${reviewKey}:${id}`;
  const firstOpen = plan?.findIndex(id => !answered(progress.itemLog, key(id))) ?? 0;
  const [index, setIndex] = useState(-1);
  useEffect(() => { update(p => beginReview(p, reviewKey)); }, [reviewKey, update]);
  if (!plan) return null;
  const at = index < 0 ? Math.max(0, firstOpen) : index;
  const id = plan[at];
  return <div className="review-set">
    <QuestionCard key={id} id={id} instance={key(id)} label={`${label} · ${at + 1} of ${plan.length}`} />
    {plan.length > 1 && <div className="row">
      <button type="button" className="button-quiet" disabled={at === 0} onClick={() => setIndex(at - 1)}>Previous</button>
      <button type="button" className="button-quiet" disabled={at === plan.length - 1 || !answered(progress.itemLog, key(id))} onClick={() => setIndex(at + 1)}>Next question</button>
    </div>}
    {firstOpen < 0 && <p className="small" role="status">All {plan.length === 1 ? 'done' : `${plan.length} answered`}. Your responses are saved.</p>}
  </div>;
}
