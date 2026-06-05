import { useState } from 'react';
import { ColorPicker } from './ColorPicker';

const DEFAULT_COLOR = '#6366f1';

interface Props {
  /** Provide to edit an existing section; omit for a new one. */
  initial?: { title: string; color: string };
  onConfirm: (title: string, color: string) => void;
  onClose: () => void;
}

export function SectionModal({ initial, onConfirm, onClose }: Props) {
  const isEdit = !!initial;
  const [title, setTitle] = useState(initial?.title ?? '');
  const [color, setColor] = useState(initial?.color ?? DEFAULT_COLOR);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onConfirm(title.trim(), color);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{isEdit ? 'Edit Section' : 'New Section'}</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Name</label>
            <input
              autoFocus
              className="form-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Section name"
            />
          </div>
          <div className="form-group">
            <label>Color</label>
            <ColorPicker value={color} onChange={setColor} />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={!title.trim()}>
              {isEdit ? 'Save' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
