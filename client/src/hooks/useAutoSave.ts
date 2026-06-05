import { useCallback, useEffect, useRef } from 'react';
import { useUIStore } from '../store/uiStore';
import { useNotebookStore } from '../store/notebookStore';

export function useAutoSave(
  notebookId: string | null,
  sectionId: string | null,
  pageId: string | null,
  intervalMs: number = 1000
) {
  const savePage = useNotebookStore((s) => s.savePage);
  const setSaveStatus = useUIStore((s) => s.setSaveStatus);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<Record<string, unknown> | null>(null);

  const save = useCallback(
    async (content: Record<string, unknown>) => {
      if (!notebookId || !sectionId || !pageId) return;
      setSaveStatus('saving');
      try {
        await savePage(notebookId, sectionId, pageId, content);
        setSaveStatus('saved', new Date());
      } catch {
        setSaveStatus('idle');
      }
    },
    [notebookId, sectionId, pageId, savePage, setSaveStatus]
  );

  const scheduleAutoSave = useCallback(
    (content: Record<string, unknown>) => {
      pendingRef.current = content;
      if (timerRef.current) clearTimeout(timerRef.current);
      if (intervalMs === 0) return;
      timerRef.current = setTimeout(() => {
        if (pendingRef.current) save(pendingRef.current);
      }, intervalMs);
    },
    [save, intervalMs]
  );

  const saveNow = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (pendingRef.current) save(pendingRef.current);
  }, [save]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return { scheduleAutoSave, saveNow };
}
