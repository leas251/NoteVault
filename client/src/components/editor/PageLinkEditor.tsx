import { useState, useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import { Editor } from '@tiptap/react';
import { Trash2 } from 'lucide-react';
import type { PageLinkItem } from './extensions/PageLink';

export interface PageLinkEditorHandle {
  open(): void;
}

interface Props {
  editor: Editor;
  pagesRef: React.MutableRefObject<PageLinkItem[]>;
}

/** Returns attrs of the currently selected pageLink atom, or null. */
function getSelectedPageLink(editor: Editor): { id: string; title: string } | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const node = (editor.state.selection as any).node;
  if (node?.type?.name === 'pageLink') {
    return { id: node.attrs.id as string, title: node.attrs.title as string };
  }
  return null;
}

export const PageLinkEditor = forwardRef<PageLinkEditorHandle, Props>(
  function PageLinkEditor({ editor, pagesRef }, ref) {
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [isEditing, setIsEditing] = useState(false);
    const [pos, setPos] = useState({ top: 0, left: 0 });
    const inputRef = useRef<HTMLInputElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const suppressRef = useRef(false);
    const justOpenedRef = useRef(false);

    function computePos() {
      const { from } = editor.state.selection;
      const coords = editor.view.coordsAtPos(from);
      return { top: coords.bottom + 8, left: coords.left };
    }

    function openPopover(editing: boolean, initialQuery: string) {
      justOpenedRef.current = true;
      requestAnimationFrame(() => { justOpenedRef.current = false; });
      setIsEditing(editing);
      setQuery(initialQuery);
      setPos(computePos());
      setIsOpen(true);
      setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select(); }, 0);
    }

    const openPopoverRef = useRef(openPopover);
    openPopoverRef.current = openPopover;

    useImperativeHandle(ref, () => ({
      open() {
        suppressRef.current = false;
        const existing = getSelectedPageLink(editor);
        openPopoverRef.current(!!existing, existing?.title ?? '');
      },
    }), [editor]);

    // Auto-open when user clicks/navigates onto a pageLink atom (NodeSelection)
    useEffect(() => {
      const handleSelection = () => {
        if (suppressRef.current) return;
        const existing = getSelectedPageLink(editor);
        if (existing) {
          openPopoverRef.current(true, existing.title);
        }
      };
      editor.on('selectionUpdate', handleSelection);
      return () => { editor.off('selectionUpdate', handleSelection); };
    }, [editor]);

    // Close on outside click.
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

    function selectPage(page: PageLinkItem) {
      suppressRef.current = true;
      const { from } = editor.state.selection;
      const replacing = !!getSelectedPageLink(editor);

      editor.chain().focus()
        .command(({ tr, dispatch }) => {
          if (dispatch) {
            // Replace selected node or insert at cursor
            const newNode = editor.schema.nodes.pageLink.create({ id: page.id, title: page.title });
            const spaceNode = editor.schema.text(' ');
            if (replacing) {
              tr.replaceSelectionWith(newNode);
            } else {
              tr.insert(from, [newNode, spaceNode]);
            }
          }
          return true;
        })
        .run();

      setIsOpen(false);
      setTimeout(() => { suppressRef.current = false; }, 400);
    }

    function remove() {
      suppressRef.current = true;
      editor.chain().focus().deleteSelection().run();
      setIsOpen(false);
      setTimeout(() => { suppressRef.current = false; }, 400);
    }

    const filtered = pagesRef.current
      .filter((p) => {
        const q = query.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.sectionTitle.toLowerCase().includes(q) ||
          (p.parentTitle?.toLowerCase() ?? '').includes(q)
        );
      })
      .slice(0, 8);

    if (!isOpen) return null;

    return (
      <div
        ref={popoverRef}
        className="page-link-editor-popover"
        style={{ top: pos.top, left: pos.left }}
      >
        <div className="page-link-editor-header">
          <input
            ref={inputRef}
            className="link-editor-input page-link-editor-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages…"
            onKeyDown={(e) => {
              if (e.key === 'Escape') setIsOpen(false);
              if (e.key === 'Enter' && filtered.length === 1) {
                e.preventDefault();
                selectPage(filtered[0]);
              }
            }}
          />
          {isEditing && (
            <button
              className="link-editor-btn link-editor-btn--danger"
              title="Remove page link"
              onMouseDown={(e) => { e.preventDefault(); remove(); }}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
        <div className="page-link-editor-list">
          {filtered.length === 0 ? (
            <div className="page-link-empty">No pages found</div>
          ) : (
            filtered.map((page) => (
              <button
                key={page.id}
                className={`page-link-item${page.parentTitle ? ' page-link-item--sub' : ''}`}
                onMouseDown={(e) => { e.preventDefault(); selectPage(page); }}
              >
                <span className="page-link-title">{page.title}</span>
                <span className="page-link-section">
                  {page.parentTitle
                    ? `${page.sectionTitle} › ${page.parentTitle}`
                    : page.sectionTitle}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    );
  }
);
