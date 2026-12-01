import type { Metadata } from 'next';
import { AfterStory } from '@/components/lesson/AfterStory';
export const metadata: Metadata = { title: 'After the story' };
export default function AfterStoryPage() {
  return <><header className="chapter-head"><h1>After the story</h1><p className="hook">Look back, weigh the evidence, and say what you think.</p></header><AfterStory /></>;
}
