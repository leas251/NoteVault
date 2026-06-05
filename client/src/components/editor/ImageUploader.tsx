import { useRef } from 'react';
import { Editor } from '@tiptap/react';
import { uploadImage } from '../../api/client';

interface Props {
  editor: Editor;
  onClose: () => void;
}

export function ImageUploader({ editor, onClose }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    try {
      const url = await uploadImage(file);
      editor.chain().focus().setImage({ src: url }).run();
    } catch (err) {
      alert('Image upload failed');
    }
    onClose();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file?.type.startsWith('image/')) handleFile(file);
  };

  const handleUrl = () => {
    const url = window.prompt('Image URL:');
    if (url) {
      editor.chain().focus().setImage({ src: url }).run();
      onClose();
    }
  };

  return (
    <div className="image-uploader-overlay" onClick={onClose}>
      <div
        className="image-uploader"
        onClick={(e) => e.stopPropagation()}
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
      >
        <h3>Insert Image</h3>
        <div className="image-uploader-drop" onClick={() => fileRef.current?.click()}>
          Drop image here or click to browse
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
            }}
          />
        </div>
        <button className="btn-secondary" onClick={handleUrl}>
          Insert from URL
        </button>
        <button className="btn-ghost" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
