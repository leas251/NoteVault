import { useUIStore } from '../../store/uiStore';
import { NotebookTree } from '../sidebar/NotebookTree';

export function NotebookPanel() {
  const { notebookPanelOpen } = useUIStore();

  if (!notebookPanelOpen) return null;

  return (
    <aside className="notebook-panel">
      <NotebookTree />
    </aside>
  );
}
