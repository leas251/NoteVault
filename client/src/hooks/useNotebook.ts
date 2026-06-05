import { useEffect } from 'react';
import { useNotebookStore } from '../store/notebookStore';
import { useUIStore } from '../store/uiStore';

export function useNotebook() {
  const { notebooks, currentNotebook, fetchNotebooks, loadNotebook } = useNotebookStore();
  const { activeNotebookId, setActiveNotebook, setActiveSection, setActivePage } = useUIStore();

  useEffect(() => {
    fetchNotebooks();
  }, [fetchNotebooks]);

  useEffect(() => {
    if (activeNotebookId && (!currentNotebook || currentNotebook.id !== activeNotebookId)) {
      loadNotebook(activeNotebookId);
    }
  }, [activeNotebookId, currentNotebook, loadNotebook]);

  const selectNotebook = (id: string) => {
    setActiveNotebook(id);
    setActiveSection(null);
    setActivePage(null);
  };

  return { notebooks, currentNotebook, activeNotebookId, selectNotebook };
}
