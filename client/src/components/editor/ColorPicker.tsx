import { useEffect, useRef } from 'react';
import { Editor } from '@tiptap/react';
import { useNotebookStore } from '../../store/notebookStore';

export const PRESET_COLORS = [
  '#000000', '#1F2937', '#374151', '#6B7280',
  '#9CA3AF', '#D1D5DB', '#F3F4F6', '#FFFFFF',
  '#EF4444', '#F97316', '#EAB308', '#22C55E',
  '#14B8A6', '#3B82F6', '#8B5CF6', '#EC4899',
];

const PRESET_LOWER = new Set(PRESET_COLORS.map((c) => c.toLowerCase()));

/** Recursively collect hex/rgb color strings from a TipTap JSON node tree. */
function extractColorsFromJson(node: Record<string, unknown>, out: Set<string>) {
  if (node.type === 'text' && Array.isArray(node.marks)) {
    for (const mark of node.marks as Record<string, unknown>[]) {
      if (mark.type === 'textStyle') {
        const color = (mark.attrs as Record<string, unknown> | undefined)?.color;
        if (typeof color === 'string' && color) out.add(color.toLowerCase());
      }
    }
  }
  if (Array.isArray(node.content)) {
    for (const child of node.content as Record<string, unknown>[]) {
      extractColorsFromJson(child, out);
    }
  }
}

interface Props {
  editor: Editor;
  anchor: DOMRect;
  onClose: () => void;
}

export function ColorPicker({ editor, anchor, onClose }: Props) {
  const { currentNotebook } = useNotebookStore();
  const popoverRef = useRef<HTMLDivElement>(null);
  const customInputRef = useRef<HTMLInputElement>(null);
  const justOpenedRef = useRef(true);

  useEffect(() => {
    requestAnimationFrame(() => { justOpenedRef.current = false; });
  }, []);

  useEffect(() => {
    const handle = (e: MouseEvent) => {
      if (justOpenedRef.current) return;
      if (!popoverRef.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [onClose]);

  // Collect all colors used anywhere in the notebook, excluding presets
  const notebookColors: string[] = [];
  if (currentNotebook) {
    const allSections = [
      ...currentNotebook.sections,
      ...currentNotebook.sectionGroups.flatMap((sg) => sg.sections),
    ];
    const allPages = allSections.flatMap((s) =>
      s.pages.flatMap((p) => [p, ...p.subPages])
    );
    const found = new Set<string>();
    for (const page of allPages) {
      extractColorsFromJson(page.content as Record<string, unknown>, found);
    }
    for (const c of found) {
      if (!PRESET_LOWER.has(c)) notebookColors.push(c);
    }
  }

  function applyColor(color: string) {
    editor.chain().focus().setColor(color).run();
    onClose();
  }

  function clearColor() {
    editor.chain().focus().unsetColor().run();
    onClose();
  }

  // Clamp so the popover stays within the viewport horizontally
  const viewportWidth = window.innerWidth;
  const popoverWidth = 220; // 8 × 22px swatch + 7 × 4px gap + 2 × 8px padding
  const left = Math.min(anchor.left, viewportWidth - popoverWidth - 8);

  return (
    <div
      ref={popoverRef}
      className="color-picker-popover"
      style={{ top: anchor.bottom + 4, left }}
    >
      {/* Preset colors */}
      <div className="color-picker-grid">
        {PRESET_COLORS.map((color) => (
          <button
            key={color}
            className="color-swatch"
            style={{ background: color }}
            title={color}
            onMouseDown={(e) => { e.preventDefault(); applyColor(color); }}
          />
        ))}
      </div>

      {/* Colors found in the notebook */}
      {notebookColors.length > 0 && (
        <>
          <div className="color-picker-label">Notebook colors</div>
          <div className="color-picker-grid">
            {notebookColors.map((color) => (
              <button
                key={color}
                className="color-swatch"
                style={{ background: color }}
                title={color}
                onMouseDown={(e) => { e.preventDefault(); applyColor(color); }}
              />
            ))}
          </div>
        </>
      )}

      <div className="color-picker-footer">
        <button
          className="color-picker-btn"
          onMouseDown={(e) => { e.preventDefault(); clearColor(); }}
        >
          Remove color
        </button>
        <button
          className="color-picker-btn"
          onMouseDown={(e) => { e.preventDefault(); customInputRef.current?.click(); }}
        >
          Custom…
          <input
            ref={customInputRef}
            type="color"
            className="sr-only"
            onChange={(e) => applyColor(e.target.value)}
          />
        </button>
      </div>
    </div>
  );
}
