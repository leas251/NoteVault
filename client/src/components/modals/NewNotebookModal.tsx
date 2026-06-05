import { useState } from 'react';
import { useNotebookStore } from '../../store/notebookStore';
import { useUIStore } from '../../store/uiStore';
import { ColorPicker } from './ColorPicker';

const DEFAULT_COLOR = '#4f46e5';

interface Props {
  onClose: () => void;
}

export function NewNotebookModal({ onClose }: Props) {
  const [title, setTitle] = useState('');
  const [color, setColor] = useState(DEFAULT_COLOR);
  const { createNotebook } = useNotebookStore();
  const { setActiveNotebook } = useUIStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const nb = await createNotebook(title.trim(), color);
    setActiveNotebook(nb.id);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>New Notebook</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Name</label>
            <input
              autoFocus
              className="form-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="My Notebook"
            />
          </div>
          <div className="form-group">
            <label>Color</label>
            <ColorPicker value={color} onChange={setColor} />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={!title.trim()}>Create</button>
          </div>
        </form>
      </div>
    </div>
  );
}
