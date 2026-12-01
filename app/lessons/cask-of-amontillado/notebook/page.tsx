import type { Metadata } from 'next';
import { Notebook } from '@/components/lesson/Notebook';
export const metadata: Metadata = { title: 'Your notebook' };
export default function NotebookPage() {
  return <><header className="chapter-head"><h1>Your notebook</h1><p className="hook">Evidence, predictions, and notes from your reading.</p></header><Notebook /></>;
}
