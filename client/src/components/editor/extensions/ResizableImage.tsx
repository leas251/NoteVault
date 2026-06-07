import Image from '@tiptap/extension-image';
import { ReactNodeViewRenderer, NodeViewWrapper } from '@tiptap/react';
import type { NodeViewProps } from '@tiptap/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlignLeft, AlignCenter, AlignRight } from 'lucide-react';

type Align = 'left' | 'center' | 'right';
type SizePreset = '25' | '50' | '75' | '100';

const SIZE_PRESETS: SizePreset[] = ['25', '50', '75', '100'];

function ResizableImageView({ node, updateAttributes, selected }: NodeViewProps) {
  const [resizing, setResizing] = useState(false);
  const startRef = useRef({ x: 0, width: 0 });
  const imgRef = useRef<HTMLImageElement>(null);
  const updateAttrsRef = useRef(updateAttributes);
  updateAttrsRef.current = updateAttributes;

  const onHandleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    startRef.current = { x: e.clientX, width: imgRef.current?.offsetWidth ?? 300 };
    setResizing(true);
  }, []);

  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: MouseEvent) => {
      const dx = e.clientX - startRef.current.x;
      const newWidth = Math.max(60, Math.round(startRef.current.width + dx));
      // Manual resize clears any active preset
      updateAttrsRef.current({ width: newWidth, sizePreset: null });
    };
    const onUp = () => setResizing(false);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
  }, [resizing]);

  const { src, alt, title, href, width, align, sizePreset } = node.attrs as {
    src: string;
    alt?: string;
    title?: string;
    href?: string | null;
    width?: number | null;
    align?: Align | null;
    sizePreset?: SizePreset | null;
  };

  const currentAlign: Align = align ?? 'left';

  // sizePreset (%) wins over manual width (px); if neither is set the image is natural size
  const wrapStyle: React.CSSProperties = sizePreset
    ? { width: `${sizePreset}%` }
    : width
    ? { width: `${width}px` }
    : {};

  return (
    <NodeViewWrapper style={{ textAlign: currentAlign }}>
      <div
        className={`resizable-image-wrap${selected ? ' selected' : ''}`}
        style={wrapStyle}
        contentEditable={false}
      >
        <img
          ref={imgRef}
          src={src}
          alt={alt ?? ''}
          title={title}
          draggable={false}
        />

        {href && (
          <div
            className="yt-play-overlay"
            title="Click to watch on YouTube"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              window.open(href, '_blank', 'noopener,noreferrer');
            }}
          >
            <span className="yt-play-btn">▶</span>
          </div>
        )}

        {selected && (
          <div className="img-controls">
            {/* Alignment */}
            <button
              className={`img-ctrl-btn${currentAlign === 'left' ? ' active' : ''}`}
              title="Align left"
              onMouseDown={(e) => { e.preventDefault(); updateAttributes({ align: 'left' }); }}
            >
              <AlignLeft size={12} />
            </button>
            <button
              className={`img-ctrl-btn${currentAlign === 'center' ? ' active' : ''}`}
              title="Align center"
              onMouseDown={(e) => { e.preventDefault(); updateAttributes({ align: 'center' }); }}
            >
              <AlignCenter size={12} />
            </button>
            <button
              className={`img-ctrl-btn${currentAlign === 'right' ? ' active' : ''}`}
              title="Align right"
              onMouseDown={(e) => { e.preventDefault(); updateAttributes({ align: 'right' }); }}
            >
              <AlignRight size={12} />
            </button>

            <span className="img-ctrl-sep" />

            {/* Size presets */}
            {SIZE_PRESETS.map((p) => (
              <button
                key={p}
                className={`img-ctrl-btn${sizePreset === p ? ' active' : ''}`}
                title={`${p}% width`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  // Choosing a preset clears the manual pixel width
                  updateAttributes({ sizePreset: p, width: null });
                }}
              >
                {p}%
              </button>
            ))}
          </div>
        )}

        {/* Drag handle — right edge */}
        <div className="img-resize-handle" onMouseDown={onHandleMouseDown} />
      </div>
    </NodeViewWrapper>
  );
}

export const ResizableImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      href: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-href') ?? null,
        renderHTML: (attrs) => attrs.href ? { 'data-href': attrs.href } : {},
      },
      width: {
        default: null,
        parseHTML(element) {
          const w = element.style.width || element.getAttribute('width');
          if (!w || w.endsWith('%')) return null; // percentages are stored in sizePreset
          return parseInt(w, 10) || null;
        },
        renderHTML(attributes) {
          if (!attributes.width) return {};
          return { width: String(attributes.width), style: `width:${attributes.width}px` };
        },
      },
      align: {
        default: null,
        parseHTML: (el) => (el.getAttribute('data-align') as Align | null) ?? null,
        renderHTML: (attrs) => attrs.align ? { 'data-align': attrs.align } : {},
      },
      sizePreset: {
        default: null,
        parseHTML: (el) => (el.getAttribute('data-size-preset') as SizePreset | null) ?? null,
        renderHTML: (attrs) =>
          attrs.sizePreset
            ? { 'data-size-preset': attrs.sizePreset, style: `width:${attrs.sizePreset}%` }
            : {},
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ResizableImageView);
  },
});
