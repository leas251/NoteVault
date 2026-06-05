import { useState } from 'react';
import { BookOpen, Trash2, Edit2, Plus } from 'lucide-react';
import { useNotebookStore } from '../../store/notebookStore';
import { useUIStore } from '../../store/uiStore';
import { NotebookSummary } from '../../types';
import { NewNotebookModal } from '../modals/NewNotebookModal';
import { RenameModal } from '../modals/RenameModal';
import { ConfirmDeleteModal } from '../modals/ConfirmDeleteModal';

export function NotebookTree() {
  const { notebooks, deleteNotebook, updateNotebook } = useNotebookStore();
  const { activeNotebookId, setActiveNotebook, setActiveSection, setActivePage } = useUIStore();
  const [showNew, setShowNew] = useState(false);
  const [renaming, setRenaming] = useState<NotebookSummary | null>(null);
  const [deleting, setDeleting] = useState<NotebookSummary | null>(null);

  const handleSelect = (nb: NotebookSummary) => {
    setActiveNotebook(nb.id);
    setActiveSection(null);
    setActivePage(null);
  };

  const handleDelete = async (nb: NotebookSummary) => {
    await deleteNotebook(nb.id);
    setDeleting(null);
  };

  const handleRename = async (title: string) => {
    if (!renaming) return;
    await updateNotebook(renaming.id, { title });
    setRenaming(null);
  };

  return (
    <div className="notebook-tree">
      <div className="panel-header">
        <span className="panel-title">Notebooks</span>
        <button className="icon-btn" title="New notebook" onClick={() => setShowNew(true)}>
          <Plus size={15} />
        </button>
      </div>

      <div className="notebook-list">
        {notebooks.map((nb) => (
          <div
            key={nb.id}
            className={`notebook-item ${activeNotebookId === nb.id ? 'active' : ''}`}
            onClick={() => handleSelect(nb)}
          >
            <span className="notebook-color" style={{ background: nb.color }} />
            <BookOpen size={14} />
            <span className="notebook-item-title">{nb.title}</span>
            <div className="notebook-item-actions" onClick={(e) => e.stopPropagation()}>
              <button title="Rename" onClick={() => setRenaming(nb)}><Edit2 size={12} /></button>
              <button title="Delete" onClick={() => setDeleting(nb)}><Trash2 size={12} /></button>
            </div>
          </div>
        ))}
        {notebooks.length === 0 && (
          <p className="empty-hint">No notebooks yet. Create one!</p>
        )}
      </div>

      {showNew && <NewNotebookModal onClose={() => setShowNew(false)} />}
      {renaming && (
        <RenameModal
          current={renaming.title}
          label="Notebook name"
          onConfirm={handleRename}
          onClose={() => setRenaming(null)}
        />
      )}
      {deleting && (
        <ConfirmDeleteModal
          name={deleting.title}
          onConfirm={() => handleDelete(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
