interface Props {
  name: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDeleteModal({ name, onConfirm, onClose }: Props) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Delete "{name}"?</h2>
        <p className="modal-text">This action cannot be undone.</p>
        <div className="modal-actions">
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-danger" onClick={onConfirm}>Delete</button>
        </div>
      </div>
    </div>
  );
}
