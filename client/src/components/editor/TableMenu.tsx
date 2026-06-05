import { useState, useEffect, useRef } from 'react';
import { Editor } from '@tiptap/react';
import { TableMap } from 'prosemirror-tables';

interface Props {
  editor: Editor;
}

// ─── helpers ──────────────────────────────────────────────────────────────────

interface ColInfo {
  colIndex: number;
  colCount: number;
  widthPercent: number;
}

// Persists across table switches so widths can be pasted into a different table.
let copiedColWidths: number[] | null = null;

function getColInfo(editor: Editor): ColInfo | null {
  const { state, view } = editor;
  const { $from } = state.selection;

  let cellDepth = -1;
  let tableDepth = -1;
  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if ((name === 'tableCell' || name === 'tableHeader') && cellDepth === -1) cellDepth = d;
    if (name === 'table') { tableDepth = d; break; }
  }
  if (cellDepth === -1 || tableDepth === -1) return null;

  const tableNode = $from.node(tableDepth);
  const tablePos  = $from.before(tableDepth);
  // offset of the cell's opening token from the table's content start
  const localCellPos = $from.before(cellDepth) - $from.start(tableDepth);

  let map: TableMap;
  try { map = TableMap.get(tableNode); } catch { return null; }

  let colIndex: number;
  try { colIndex = map.colCount(localCellPos); } catch { return null; }

  // read stored pixel width from the first-row cell in this column
  const firstCell = tableNode.nodeAt(map.map[colIndex]);
  const storedPx  = firstCell?.attrs.colwidth?.[0] as number | undefined;

  const tableDOM  = view.nodeDOM(tablePos) as HTMLElement | null;
  const tableWidth = tableDOM?.offsetWidth ?? 0;

  const widthPercent = storedPx && tableWidth
    ? Math.round(storedPx / tableWidth * 1000) / 10   // one decimal
    : Math.round(1000 / map.width) / 10;               // equal distribution estimate

  return { colIndex, colCount: map.width, widthPercent };
}

function applyColWidth(editor: Editor, colIndex: number, percent: number) {
  if (percent < 1 || percent > 100) return;

  const { state, view } = editor;
  const { $from } = state.selection;

  let tableDepth = -1;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name === 'table') { tableDepth = d; break; }
  }
  if (tableDepth === -1) return;

  const tableNode  = $from.node(tableDepth);
  const tablePos   = $from.before(tableDepth);
  const tableDOM   = view.nodeDOM(tablePos) as HTMLElement | null;
  const tableWidth = tableDOM?.offsetWidth ?? 0;
  if (!tableWidth) return;

  let map: TableMap;
  try { map = TableMap.get(tableNode); } catch { return; }

  const pixelWidth = Math.round(tableWidth * percent / 100);
  const tr = state.tr;

  for (let row = 0; row < map.height; row++) {
    const localPos = map.map[row * map.width + colIndex];
    const cellNode = tableNode.nodeAt(localPos);
    if (!cellNode) continue;
    tr.setNodeMarkup(tablePos + 1 + localPos, undefined, {
      ...cellNode.attrs,
      colwidth: [pixelWidth],
    });
  }
  view.dispatch(tr);
}

function distributeEqually(editor: Editor) {
  const { state, view } = editor;
  const { $from } = state.selection;

  let tableDepth = -1;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name === 'table') { tableDepth = d; break; }
  }
  if (tableDepth === -1) return;

  const tableNode  = $from.node(tableDepth);
  const tablePos   = $from.before(tableDepth);
  const tableDOM   = view.nodeDOM(tablePos) as HTMLElement | null;
  const tableWidth = tableDOM?.offsetWidth ?? 0;
  if (!tableWidth) return;

  let map: TableMap;
  try { map = TableMap.get(tableNode); } catch { return; }

  const colWidth = Math.round(tableWidth / map.width);
  const tr = state.tr;

  for (let i = 0; i < map.map.length; i++) {
    const localPos = map.map[i];
    const cellNode = tableNode.nodeAt(localPos);
    if (!cellNode) continue;
    tr.setNodeMarkup(tablePos + 1 + localPos, undefined, {
      ...cellNode.attrs,
      colwidth: [colWidth],
    });
  }
  view.dispatch(tr);
}

function getAllColWidths(editor: Editor): number[] | null {
  const { state, view } = editor;
  const { $from } = state.selection;

  let tableDepth = -1;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name === 'table') { tableDepth = d; break; }
  }
  if (tableDepth === -1) return null;

  const tableNode = $from.node(tableDepth);
  const tablePos  = $from.before(tableDepth);
  const tableDOM  = view.nodeDOM(tablePos) as HTMLElement | null;
  const tableWidth = tableDOM?.offsetWidth ?? 0;
  if (!tableWidth) return null;

  let map: TableMap;
  try { map = TableMap.get(tableNode); } catch { return null; }

  return Array.from({ length: map.width }, (_, col) => {
    const firstCell = tableNode.nodeAt(map.map[col]);
    const storedPx  = firstCell?.attrs.colwidth?.[0] as number | undefined;
    return storedPx
      ? Math.round(storedPx / tableWidth * 1000) / 10
      : Math.round(1000 / map.width) / 10;
  });
}

// Scales source percentages proportionally to fill targetCount columns.
function redistribute(widths: number[], targetCount: number): number[] {
  if (!widths.length || !targetCount) return Array(targetCount).fill(100 / targetCount);
  const total = widths.reduce((s, w) => s + w, 0) || 100;
  const norm  = widths.map(w => w / total * 100);
  if (norm.length === targetCount) return norm;
  if (norm.length > targetCount) {
    const trimmed = norm.slice(0, targetCount);
    const t = trimmed.reduce((s, w) => s + w, 0);
    return trimmed.map(w => w / t * 100);
  }
  // Fewer source cols: distribute leftover equally to extra columns.
  const remainder = 100 - norm.reduce((s, w) => s + w, 0);
  const extra     = targetCount - norm.length;
  return [...norm, ...Array(extra).fill(Math.max(remainder / extra, 0))];
}

function pasteColWidths(editor: Editor, sourceWidths: number[]) {
  const { state, view } = editor;
  const { $from } = state.selection;

  let tableDepth = -1;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name === 'table') { tableDepth = d; break; }
  }
  if (tableDepth === -1) return;

  const tableNode  = $from.node(tableDepth);
  const tablePos   = $from.before(tableDepth);
  const tableDOM   = view.nodeDOM(tablePos) as HTMLElement | null;
  const tableWidth = tableDOM?.offsetWidth ?? 0;
  if (!tableWidth) return;

  let map: TableMap;
  try { map = TableMap.get(tableNode); } catch { return; }

  const targetWidths = redistribute(sourceWidths, map.width);
  const tr = state.tr;

  for (let col = 0; col < map.width; col++) {
    const px = Math.round(tableWidth * targetWidths[col] / 100);
    for (let row = 0; row < map.height; row++) {
      const localPos = map.map[row * map.width + col];
      const cellNode = tableNode.nodeAt(localPos);
      if (!cellNode) continue;
      tr.setNodeMarkup(tablePos + 1 + localPos, undefined, { ...cellNode.attrs, colwidth: [px] });
    }
  }
  view.dispatch(tr);
}

// ─── component ────────────────────────────────────────────────────────────────

export function TableMenu({ editor }: Props) {
  if (!editor.isActive('table')) return null;

  const [colInfo, setColInfo]   = useState<ColInfo | null>(null);
  const [widthInput, setWidthInput] = useState('');
  const [hasCopied, setHasCopied] = useState(() => copiedColWidths !== null);
  const [vAlign, setVAlign] = useState<string | null>(null);
  const prevCellPos = useRef(-1);

  useEffect(() => {
    const sync = () => {
      const { $from } = editor.state.selection;
      let cellDepth = -1;
      for (let d = $from.depth; d > 0; d--) {
        const n = $from.node(d).type.name;
        if (n === 'tableCell' || n === 'tableHeader') { cellDepth = d; break; }
      }
      const cellPos = cellDepth >= 0 ? $from.before(cellDepth) : -1;

      // Only recalculate when the cursor moves to a different cell
      if (cellPos === prevCellPos.current) return;
      prevCellPos.current = cellPos;

      const info = getColInfo(editor);
      setColInfo(info);
      if (info) setWidthInput(String(info.widthPercent));

      if (cellDepth >= 0) {
        setVAlign(($from.node(cellDepth).attrs.verticalAlign as string | null) ?? null);
      }
    };

    sync();
    editor.on('selectionUpdate', sync);
    return () => { editor.off('selectionUpdate', sync); };
  }, [editor]);

  const handleSetVAlign = (align: string) => {
    const type = editor.isActive('tableHeader') ? 'tableHeader' : 'tableCell';
    editor.chain().focus().updateAttributes(type, { verticalAlign: align }).run();
    setVAlign(align);
    prevCellPos.current = -1; // force sync on next selectionUpdate
  };

  const handleCopyWidths = () => {
    const widths = getAllColWidths(editor);
    if (!widths) return;
    copiedColWidths = widths;
    setHasCopied(true);
  };

  const handlePasteWidths = () => {
    if (!copiedColWidths) return;
    pasteColWidths(editor, copiedColWidths);
    editor.commands.focus();
  };

  const commitWidth = () => {
    if (!colInfo) return;
    const val = parseFloat(widthInput);
    if (!isNaN(val)) {
      applyColWidth(editor, colInfo.colIndex, val);
      editor.commands.focus();
    }
  };

  const btn = (label: string, onClick: () => void) => (
    <button key={label} className="table-menu-btn" onClick={onClick}>
      {label}
    </button>
  );

  return (
    <div className="table-menu">
      {btn('+ col before',  () => editor.chain().focus().addColumnBefore().run())}
      {btn('+ col after',   () => editor.chain().focus().addColumnAfter().run())}
      {btn('Del col',       () => editor.chain().focus().deleteColumn().run())}
      {btn('+ row before',  () => editor.chain().focus().addRowBefore().run())}
      {btn('+ row after',   () => editor.chain().focus().addRowAfter().run())}
      {btn('Del row',       () => editor.chain().focus().deleteRow().run())}
      {btn('Merge',         () => editor.chain().focus().mergeCells().run())}
      {btn('Split',         () => editor.chain().focus().splitCell().run())}
      {btn('Header',        () => editor.chain().focus().toggleHeaderRow().run())}
      {btn('Del table',     () => editor.chain().focus().deleteTable().run())}

      {colInfo && (
        <>
          <div className="table-menu-sep" />
          <div className="table-menu-col-width">
            <span className="table-menu-col-label">
              Col {colInfo.colIndex + 1}/{colInfo.colCount}
            </span>
            <input
              type="number"
              min="1"
              max="100"
              step="0.5"
              value={widthInput}
              onChange={(e) => setWidthInput(e.target.value)}
              onBlur={commitWidth}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitWidth(); } }}
              className="table-menu-col-input"
              title="Column width in percent (Enter to apply)"
            />
            <span className="table-menu-col-unit">%</span>
            <button
              className="table-menu-btn"
              onClick={() => { distributeEqually(editor); editor.commands.focus(); }}
              title="Distribute all columns equally"
            >
              Equal
            </button>
            <div className="table-menu-sep" />
            <button
              className="table-menu-btn"
              onClick={handleCopyWidths}
              title="Copy all column widths to clipboard"
            >
              Copy widths
            </button>
            {hasCopied && (
              <button
                className="table-menu-btn"
                onClick={handlePasteWidths}
                title={`Paste column widths (${copiedColWidths?.length} cols) — scales to fit if column count differs`}
              >
                Paste widths
              </button>
            )}
            <div className="table-menu-sep" />
            <span className="table-menu-col-label">V-align</span>
            {(['top', 'middle', 'bottom'] as const).map((a) => (
              <button
                key={a}
                className={`table-menu-btn ${vAlign === a ? 'active' : ''}`}
                onClick={() => handleSetVAlign(a)}
                title={`Vertical align: ${a}`}
              >
                {a[0].toUpperCase() + a.slice(1)}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
