import { useState, useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import { Editor } from '@tiptap/react';
import { Check, Trash2, ExternalLink } from 'lucide-react';

export interface LinkEditorHandle {
  open(): void;
}

interface Props {
  editor: Editor;
}

export const LinkEditor = forwardRef<LinkEditorHandle, Props>(function LinkEditor({ editor }, ref) {
  const [isOpen, setIsOpen] = useState(false);
  const [href, setHref] = useState('');
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const wasInLinkRef = useRef(false);
  const suppressRef = useRef(false);
  // Set to true when the popover is being opened so the outside-click handler
  // doesn't immediately close it (the opening mousedown bubbles to document).
  const justOpenedRef = useRef(false);

  function getPos() {
    const { from } = editor.state.selection;
    const coords = editor.view.coordsAtPos(from);
    return { top: coords.bottom + 8, left: coords.left };
  }

  function showPopover() {
    justOpenedRef.current = true;
    requestAnimationFrame(() => { justOpenedRef.current = false; });
    const attrs = editor.getAttributes('link');
    setHref(attrs.href ?? '');
    setPos(getPos());
    setIsOpen(true);
    setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select(); }, 0);
  }

  // Stable ref so the selectionUpdate closure always calls the latest showPopover
  const showPopoverRef = useRef(showPopover);
  showPopoverRef.current = showPopover;

  useImperativeHandle(ref, () => ({
    open() {
      suppressRef.current = false;
      showPopoverRef.current();
    },
  }), []);

  // Auto-open when cursor enters a link, auto-close when it leaves
  useEffect(() => {
    const handleSelection = () => {
      const inLink = editor.isActive('link');
      if (inLink && !wasInLinkRef.current) {
        wasInLinkRef.current = true;
        if (!suppressRef.current) showPopoverRef.current();
      } else if (!inLink && wasInLinkRef.current) {
        wasInLinkRef.current = false;
        suppressRef.current = false;
        setIsOpen(false);
      }
    };
    editor.on('selectionUpdate', handleSelection);
    return () => { editor.off('selectionUpdate', handleSelection); };
  }, [editor]);

  // Close on click outside the popover.
  // justOpenedRef prevents the toolbar's opening mousedown from immediately closing
  // the popover when it bubbles up to the document listener.
  useEffect(() => {
    if (!isOpen) return;
    const handle = (e: MouseEvent) => {
      if (justOpenedRef.current) return;
      if (!popoverRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [isOpen]);

  function save() {
    const url = href.trim();
    if (url) {
      editor.chain().focus().extendMarkRange('link').setLink({ href: url, target: '_blank' }).run();
    } else {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
    }
    suppressRef.current = true;
    setIsOpen(false);
    setTimeout(() => { suppressRef.current = false; }, 400);
  }

  function remove() {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    suppressRef.current = true;
    setIsOpen(false);
    setTimeout(() => { suppressRef.current = false; }, 400);
  }

  if (!isOpen) return null;

  return (
    <div
      ref={popoverRef}
      className="link-editor-popover"
      style={{ top: pos.top, left: pos.left }}
    >
      <input
        ref={inputRef}
        className="link-editor-input"
        value={href}
        onChange={(e) => setHref(e.target.value)}
        placeholder="https://..."
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); save(); }
          if (e.key === 'Escape') setIsOpen(false);
        }}
      />
      <button
        className="link-editor-btn"
        title="Apply (Enter)"
        onMouseDown={(e) => { e.preventDefault(); save(); }}
      >
        <Check size={13} />
      </button>
      <button
        className="link-editor-btn link-editor-btn--danger"
        title="Remove link"
        onMouseDown={(e) => { e.preventDefault(); remove(); }}
      >
        <Trash2 size={13} />
      </button>
      {href.trim() && (
        <a
          className="link-editor-btn"
          href={href.trim()}
          target="_blank"
          rel="noreferrer"
          title="Open in new tab"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <ExternalLink size={13} />
        </a>
      )}
    </div>
  );
});
