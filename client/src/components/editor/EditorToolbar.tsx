import { ReactNode, useRef } from 'react';
import { Editor } from '@tiptap/react';
import {
  Bold, Italic, Underline, Strikethrough, Subscript, Superscript,
  Heading1, Heading2, Heading3, Heading4,
  List, ListOrdered, CheckSquare,
  Quote, Code, Code2, Minus,
  Table, Image, Link,
  AlignLeft, AlignCenter, AlignRight,
  Highlighter, Palette, BookOpen, Printer,
  CornerUpLeft, CornerDownRight,
} from 'lucide-react';
import { useUIStore } from '../../store/uiStore';

interface Props {
  editor: Editor;
  onImageUpload: () => void;
}

export function EditorToolbar({ editor, onImageUpload }: Props) {
  const colorRef = useRef<HTMLInputElement>(null);
  const highlightRef = useRef<HTMLInputElement>(null);
  const { pageWidth, setPageWidth } = useUIStore();

  const btn = (active: boolean, onClick: () => void, title: string, children: ReactNode) => (
    <button
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      title={title}
      className={`toolbar-btn ${active ? 'active' : ''}`}
    >
      {children}
    </button>
  );

  const indentContent = () => {
    editor.chain().focus().sinkListItem('listItem').run() ||
    editor.chain().focus().sinkListItem('taskItem').run() ||
    editor.chain().focus().indent().run();
  };
  const outdentContent = () => {
    editor.chain().focus().liftListItem('listItem').run() ||
    editor.chain().focus().liftListItem('taskItem').run() ||
    editor.chain().focus().outdent().run();
  };

  const insertTable = () => {
    editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  };

  const insertLink = () => {
    const url = window.prompt('URL:');
    if (url) editor.chain().focus().setLink({ href: url }).run();
  };

  const insertToc = () => {
    const headings = editor.getJSON().content?.filter((n) => n.type === 'heading') ?? [];
    if (!headings.length) return;
    const tocHtml = headings
      .map((h: { attrs?: { level?: number }; content?: { text?: string }[] }) => {
        const level = h.attrs?.level ?? 1;
        const text = h.content?.map((c: { text?: string }) => c.text || '').join('') ?? '';
        return `<li style="margin-left:${(level - 1) * 16}px"><a href="#${text}">${text}</a></li>`;
      })
      .join('');
    editor.chain().focus().insertContent(`<ul>${tocHtml}</ul>`).run();
  };

  return (
    <div className="editor-toolbar">
      {/* Headings */}
      <div className="toolbar-group">
        {btn(editor.isActive('heading', { level: 1 }), () => editor.chain().focus().toggleHeading({ level: 1 }).run(), 'H1', <Heading1 size={15} />)}
        {btn(editor.isActive('heading', { level: 2 }), () => editor.chain().focus().toggleHeading({ level: 2 }).run(), 'H2', <Heading2 size={15} />)}
        {btn(editor.isActive('heading', { level: 3 }), () => editor.chain().focus().toggleHeading({ level: 3 }).run(), 'H3', <Heading3 size={15} />)}
        {btn(editor.isActive('heading', { level: 4 }), () => editor.chain().focus().toggleHeading({ level: 4 }).run(), 'H4', <Heading4 size={15} />)}
      </div>
      <div className="toolbar-sep" />

      {/* Basic formatting */}
      <div className="toolbar-group">
        {btn(editor.isActive('bold'), () => editor.chain().focus().toggleBold().run(), 'Bold', <Bold size={15} />)}
        {btn(editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run(), 'Italic', <Italic size={15} />)}
        {btn(editor.isActive('underline'), () => editor.chain().focus().toggleUnderline().run(), 'Underline', <Underline size={15} />)}
        {btn(editor.isActive('strike'), () => editor.chain().focus().toggleStrike().run(), 'Strikethrough', <Strikethrough size={15} />)}
        {btn(editor.isActive('subscript'), () => editor.chain().focus().toggleSubscript().run(), 'Subscript', <Subscript size={15} />)}
        {btn(editor.isActive('superscript'), () => editor.chain().focus().toggleSuperscript().run(), 'Superscript', <Superscript size={15} />)}
      </div>
      <div className="toolbar-sep" />

      {/* Color */}
      <div className="toolbar-group">
        <button
          className="toolbar-btn"
          title="Text color"
          onMouseDown={(e) => { e.preventDefault(); colorRef.current?.click(); }}
        >
          <Palette size={15} />
          <input
            ref={colorRef}
            type="color"
            className="sr-only"
            onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
          />
        </button>
        <button
          className="toolbar-btn"
          title="Highlight"
          onMouseDown={(e) => { e.preventDefault(); highlightRef.current?.click(); }}
        >
          <Highlighter size={15} />
          <input
            ref={highlightRef}
            type="color"
            className="sr-only"
            defaultValue="#fef08a"
            onChange={(e) => editor.chain().focus().setHighlight({ color: e.target.value }).run()}
          />
        </button>
      </div>
      <div className="toolbar-sep" />

      {/* Lists */}
      <div className="toolbar-group">
        {btn(editor.isActive('bulletList'), () => editor.chain().focus().toggleBulletList().run(), 'Bullet list', <List size={15} />)}
        {btn(editor.isActive('orderedList'), () => editor.chain().focus().toggleOrderedList().run(), 'Ordered list', <ListOrdered size={15} />)}
        {btn(editor.isActive('taskList'), () => editor.chain().focus().toggleTaskList().run(), 'Task list', <CheckSquare size={15} />)}
        {btn(false, outdentContent, 'Outdent (Shift+Tab)', <CornerUpLeft size={15} />)}
        {btn(false, indentContent, 'Indent (Tab)', <CornerDownRight size={15} />)}
        {btn(editor.isActive('blockquote'), () => editor.chain().focus().toggleBlockquote().run(), 'Blockquote', <Quote size={15} />)}
        {btn(editor.isActive('code'), () => editor.chain().focus().toggleCode().run(), 'Inline code', <Code size={15} />)}
        {btn(editor.isActive('codeBlock'), () => editor.chain().focus().toggleCodeBlock().run(), 'Code block', <Code2 size={15} />)}
        <button className="toolbar-btn" title="Horizontal rule" onMouseDown={(e) => { e.preventDefault(); editor.chain().focus().setHorizontalRule().run(); }}>
          <Minus size={15} />
        </button>
      </div>
      <div className="toolbar-sep" />

      {/* Alignment */}
      <div className="toolbar-group">
        {btn(editor.isActive({ textAlign: 'left' }), () => editor.chain().focus().setTextAlign('left').run(), 'Align left', <AlignLeft size={15} />)}
        {btn(editor.isActive({ textAlign: 'center' }), () => editor.chain().focus().setTextAlign('center').run(), 'Align center', <AlignCenter size={15} />)}
        {btn(editor.isActive({ textAlign: 'right' }), () => editor.chain().focus().setTextAlign('right').run(), 'Align right', <AlignRight size={15} />)}
      </div>
      <div className="toolbar-sep" />

      {/* Rich blocks */}
      <div className="toolbar-group">
        <button className="toolbar-btn" title="Insert table" onMouseDown={(e) => { e.preventDefault(); insertTable(); }}>
          <Table size={15} />
        </button>
        <button className="toolbar-btn" title="Insert image" onMouseDown={(e) => { e.preventDefault(); onImageUpload(); }}>
          <Image size={15} />
        </button>
        <button className={`toolbar-btn ${editor.isActive('link') ? 'active' : ''}`} title="Insert link" onMouseDown={(e) => { e.preventDefault(); insertLink(); }}>
          <Link size={15} />
        </button>
        <button className="toolbar-btn" title="Table of contents" onMouseDown={(e) => { e.preventDefault(); insertToc(); }}>
          <BookOpen size={15} />
        </button>
      </div>
      <div className="toolbar-sep" />

      {/* Font family */}
      <div className="toolbar-group">
        <select
          className="toolbar-select"
          onChange={(e) => {
            if (e.target.value) {
              editor.chain().focus().setFontFamily(e.target.value).run();
            }
          }}
          defaultValue=""
          title="Font family"
        >
          <option value="">Font</option>
          <option value="Inter, sans-serif">Sans-serif</option>
          <option value="Georgia, serif">Serif</option>
          <option value="JetBrains Mono, monospace">Mono</option>
        </select>

        <select
          className="toolbar-select"
          onChange={(e) => {
            if (e.target.value) {
              editor.chain().focus().setFontSize(e.target.value).run();
            }
          }}
          defaultValue=""
          title="Font size"
        >
          <option value="">Size</option>
          <option value="12px">12</option>
          <option value="14px">14</option>
          <option value="16px">16</option>
          <option value="18px">18</option>
          <option value="20px">20</option>
          <option value="24px">24</option>
          <option value="32px">32</option>
        </select>
      </div>
      <div className="toolbar-sep" />

      {/* Page width */}
      <div className="toolbar-group">
        <span className="toolbar-width-px">{pageWidth}px</span>
        <button
          className={`toolbar-btn ${pageWidth <= 720 ? 'active' : ''}`}
          title="Narrow (680px)"
          onMouseDown={(e) => { e.preventDefault(); setPageWidth(680); }}
        >N</button>
        <button
          className={`toolbar-btn ${pageWidth > 720 && pageWidth <= 1020 ? 'active' : ''}`}
          title="Medium (900px)"
          onMouseDown={(e) => { e.preventDefault(); setPageWidth(900); }}
        >M</button>
        <button
          className={`toolbar-btn ${pageWidth > 1020 ? 'active' : ''}`}
          title="Wide (1200px)"
          onMouseDown={(e) => { e.preventDefault(); setPageWidth(1200); }}
        >W</button>
      </div>
      <div className="toolbar-sep" />

      {/* Print */}
      <div className="toolbar-group">
        {btn(false, () => window.print(), 'Print page (Ctrl+P)', <Printer size={15} />)}
      </div>
    </div>
  );
}
