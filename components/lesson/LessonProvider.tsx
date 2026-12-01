'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { freshProgress, loadProgress, STORAGE_KEY, syncCompletion, type Progress } from '@/lib/progress';
import type { PracticeInput } from '@/lib/practice';

export type OllieRequest = { sceneId: string; message?: string; practice?: PracticeInput };
type LessonState = {
  progress: Progress; ready: boolean; storageIssue: boolean;
  update: (change: (progress: Progress) => Progress) => void;
  activeScene: string; setActiveScene: (id: string) => void;
  ollie: OllieRequest | null; openOllie: (request: OllieRequest) => void; closeOllie: () => void;
};
const Context = createContext<LessonState | null>(null);
export function useLesson() {
  const value = useContext(Context);
  if (!value) throw new Error('useLesson needs a LessonProvider.');
  return value;
}

export function LessonProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<Progress>(() => freshProgress());
  const [ready, setReady] = useState(false);
  const [storageIssue, setStorageIssue] = useState(false);
  const [activeScene, setActiveScene] = useState('');
  const [ollie, setOllie] = useState<OllieRequest | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    try { setProgress(loadProgress(localStorage, 1 + Math.floor(Math.random() * 1e6))); } catch { setStorageIssue(true); }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); setStorageIssue(false); } catch { setStorageIssue(true); }
  }, [progress, ready]);

  const update = useCallback((change: (progress: Progress) => Progress) => setProgress(p => syncCompletion(change(p))), []);
  const openOllie = useCallback((request: OllieRequest) => { opener.current = document.activeElement as HTMLElement | null; setOllie(request); }, []);
  const closeOllie = useCallback(() => { setOllie(null); opener.current?.focus?.({ preventScroll: true }); }, []);
  const value = useMemo(() => ({ progress, ready, storageIssue, update, activeScene, setActiveScene, ollie, openOllie, closeOllie }), [progress, ready, storageIssue, update, activeScene, ollie, openOllie, closeOllie]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
