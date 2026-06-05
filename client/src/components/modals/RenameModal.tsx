import { useState } from 'react';

interface Props {
  current: string;
  label: string;
  onConfirm: (value: string) => void;
  onClose: () => void;
}

export function RenameModal({ current, label, onConfirm, onClose }: Props) {
  const [value, setValue] = useState(current);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value.trim()) onConfirm(value.trim());
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Rename</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>{label}</label>
            <input
              autoFocus
              className="form-input"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && onClose()}
            />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={!value.trim()}>Rename</button>
          </div>
        </form>
      </div>
    </div>
  );
}
