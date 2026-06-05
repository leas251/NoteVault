import { useEffect, useState } from 'react';
import { Editor } from '@tiptap/react';
import { X } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';

interface Heading {
  level: number;
  text: string;
  pos: number;
}

interface OutlinePanelProps {
  editor: Editor;
}

export function OutlinePanel({ editor }: OutlinePanelProps) {
  const { toggleOutlinePanel } = useUIStore();
  const [headings, setHeadings] = useState<Heading[]>([]);

  useEffect(() => {
    const sync = () => {
      const found: Heading[] = [];
      editor.state.doc.descendants((node, pos) => {
        // Skip entire table subtrees so headings inside cells are excluded.
        if (node.type.name === 'table') return false;
        if (node.type.name === 'heading') {
          found.push({ level: node.attrs.level as number, text: node.textContent, pos });
        }
      });
      setHeadings(found);
    };

    sync();
    // 'transaction' fires even when setContent is called with emitUpdate:false
    // (which suppresses 'update'). Filter to doc changes only to skip cursor movements.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const onTransaction = ({ transaction }: any) => { if (transaction.docChanged) sync(); };
    editor.on('transaction', onTransaction);
    return () => { editor.off('transaction', onTransaction); };
  }, [editor]);

  const scrollTo = (pos: number) => {
    const domInfo = editor.view.domAtPos(pos + 1);
    const node = domInfo.node instanceof HTMLElement
      ? domInfo.node
      : domInfo.node.parentElement;
    node?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    editor.commands.focus();
  };

  return (
    <div className="outline-panel">
      <div className="outline-panel-header">
        <span>Outline</span>
        <button className="icon-btn" onClick={toggleOutlinePanel} title="Close outline">
          <X size={14} />
        </button>
      </div>

      <div className="outline-panel-body">
        {headings.length === 0 ? (
          <p className="outline-empty">No headings</p>
        ) : (
          headings.map((h, i) => (
            <div
              key={i}
              className="outline-heading-item"
              style={{ paddingLeft: `${12 + (h.level - 1) * 12}px` }}
              onClick={() => scrollTo(h.pos)}
              title={h.text}
            >
              {h.text || <em>Untitled</em>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
