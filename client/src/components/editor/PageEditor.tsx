import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import TextStyle from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { CustomTableCell, CustomTableHeader } from './extensions/TableCellExtensions';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import { ResizableImage } from './extensions/ResizableImage';
import { TaskList } from '@tiptap/extension-task-list';
import { TaskItem } from '@tiptap/extension-task-item';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import FontFamily from '@tiptap/extension-font-family';
import { createLowlight, common } from 'lowlight';

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useNotebookStore } from '../../store/notebookStore';
import { useUIStore } from '../../store/uiStore';
import { useAutoSave } from '../../hooks/useAutoSave';
import { usePage } from '../../hooks/usePage';
import { EditorToolbar } from './EditorToolbar';
import { TableMenu } from './TableMenu';
import { ImageUploader } from './ImageUploader';
import { OutlinePanel } from './OutlinePanel';
import { FontSize } from './extensions/FontSize';
import { Indent } from './extensions/Indent';
import { Callout } from './extensions/Callout';
import { createPageLinkExtension, PageLinkItem } from './extensions/PageLink';
import { handleEditorPaste } from './pasteHandler';
import { LinkEditor, type LinkEditorHandle } from './LinkEditor';
import { PageLinkEditor, type PageLinkEditorHandle } from './PageLinkEditor';
import type { Editor } from '@tiptap/react';

const lowlight = createLowlight(common);

export function PageEditor() {
  const { activeSection, activePage, allSections } = usePage();
  const { activeNotebookId, activeSectionId, activePageId, outlinePanelOpen, pageWidth, setPageWidth, setActiveSection, setActivePage } = useUIStore();
  const { updatePageMeta } = useNotebookStore();
  const { scheduleAutoSave, saveNow } = useAutoSave(
    activeNotebookId,
    activeSectionId,
    activePageId
  );
  const [showImageUploader, setShowImageUploader] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);
  const linkEditorRef = useRef<LinkEditorHandle>(null);
  const pageLinkEditorRef = useRef<PageLinkEditorHandle>(null);

  const pageId = activePage?.id;
  const pageContent = activePage?.content;

  // Keep pages ref up-to-date without recreating the extension
  const pagesRef = useRef<PageLinkItem[]>([]);
  pagesRef.current = allSections.flatMap((s) => [
    ...s.pages.map((p) => ({ id: p.id, title: p.title, sectionTitle: s.title, sectionId: s.id })),
    ...s.pages.flatMap((p) =>
      p.subPages.map((sp) => ({
        id: sp.id,
        title: sp.title,
        sectionTitle: s.title,
        sectionId: s.id,
        parentTitle: p.title,
      }))
    ),
  ]);

  // Updated every render so the closure inside useEditor always has current data
  const navigateToPageRef = useRef<(pageId: string) => void>(() => {});
  navigateToPageRef.current = (pageId: string) => {
    const item = pagesRef.current.find((p) => p.id === pageId);
    if (item) {
      setActiveSection(item.sectionId);
      setActivePage(pageId);
    }
  };

  const PageLinkExtension = useMemo(
    () => createPageLinkExtension(() => pagesRef.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Use a ref so onUpdate always calls the latest scheduleAutoSave without
  // needing to recreate the editor when the active page changes.
  const scheduleAutoSaveRef = useRef(scheduleAutoSave);
  scheduleAutoSaveRef.current = scheduleAutoSave;

  // Ref so the handlePaste closure can always reach the live editor instance
  // (editorProps is created once during useEditor; we update the ref each render).
  const editorRef = useRef<Editor | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ codeBlock: false }),
      Underline,
      Subscript,
      Superscript,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      FontFamily,
      FontSize,
      Table.configure({ resizable: true }),
      TableRow,
      CustomTableCell,
      CustomTableHeader,
      ResizableImage.configure({ inline: false, allowBase64: false }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Link.configure({ openOnClick: false }),
      TaskList,
      TaskItem.configure({ nested: true }),
      CodeBlockLowlight.configure({ lowlight }),
      Indent,
      Placeholder.configure({ placeholder: 'Start writing…' }),
      CharacterCount,
      Callout,
      PageLinkExtension,
    ],
    content: pageContent ?? { type: 'doc', content: [{ type: 'paragraph' }] },
    onUpdate: ({ editor: ed }) => {
      scheduleAutoSaveRef.current(ed.getJSON() as Record<string, unknown>);
    },
    editorProps: {
      handlePaste(_view, event) {
        const ed = editorRef.current;
        if (!ed) return false;
        return handleEditorPaste(event, ed) ?? false;
      },
      handleDOMEvents: {
        click(_view, event) {
          const target = (event.target as HTMLElement).closest('[data-page-link]');
          if (!target) return false;
          const pageId = target.getAttribute('data-page-link');
          if (pageId) navigateToPageRef.current(pageId);
          return !!pageId;
        },
      },
    },
  });

  // Keep editorRef in sync so the handlePaste closure above always has a live reference
  editorRef.current = editor;

  // Sync editor content when active page changes
  useEffect(() => {
    if (!editor || !pageContent) return;
    const current = editor.getJSON();
    if (JSON.stringify(current) !== JSON.stringify(pageContent)) {
      editor.commands.setContent(
        pageContent as Parameters<typeof editor.commands.setContent>[0],
        false
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId]);

  // Sync title input when page changes
  useEffect(() => {
    setTitleValue(activePage?.title ?? '');
    setEditingTitle(false);
  }, [activePage?.title, pageId]);

  // Ctrl+S
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        saveNow();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [saveNow]);

  const handleWidthDragStart = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const wrap = wrapRef.current;
    if (!wrap) return;
    const onMove = (ev: PointerEvent) => {
      const rect = wrap.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const half = ev.clientX - centerX;
      if (half > 0) setPageWidth(Math.round(half * 2));
    };
    e.currentTarget.addEventListener('pointermove', onMove);
    e.currentTarget.addEventListener('pointerup', () => {
      e.currentTarget.removeEventListener('pointermove', onMove);
    }, { once: true });
  }, [setPageWidth]);

  const commitTitle = useCallback(async () => {
    setEditingTitle(false);
    if (!activeNotebookId || !activeSectionId || !activePageId) return;
    if (titleValue !== activePage?.title) {
      await updatePageMeta(activeNotebookId, activeSectionId, activePageId, titleValue);
    }
  }, [activeNotebookId, activeSectionId, activePageId, titleValue, activePage, updatePageMeta]);

  if (!activePage) {
    return (
      <div className="editor-empty">
        <p>Select or create a page to start writing.</p>
      </div>
    );
  }

  return (
    <div className="page-editor">
      <div className="page-editor-main">
        {editor && (
          <>
            <EditorToolbar
              editor={editor}
              onImageUpload={() => setShowImageUploader(true)}
              onLinkEdit={() => linkEditorRef.current?.open()}
              onPageLinkEdit={() => pageLinkEditorRef.current?.open()}
            />
            {editor.isActive('table') && <TableMenu editor={editor} />}
          </>
        )}

        <div className="page-content-wrap" ref={wrapRef}>
          <div className="page-content" style={{ maxWidth: pageWidth }}>
            <div className="page-title-row">
              {editingTitle ? (
                <input
                  className="page-title-input"
                  value={titleValue}
                  onChange={(e) => setTitleValue(e.target.value)}
                  onBlur={commitTitle}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void commitTitle();
                    if (e.key === 'Escape') {
                      setTitleValue(activePage.title);
                      setEditingTitle(false);
                    }
                  }}
                  autoFocus
                />
              ) : (
                <h1 className="page-title" onClick={() => setEditingTitle(true)}>
                  {activePage.title}
                </h1>
              )}
            </div>
            <EditorContent editor={editor} className="tiptap-editor" />
          </div>
          <div
            className="page-width-guide-left"
            style={{ left: `calc(50% - ${pageWidth / 2}px)` }}
          />
          <div
            className="page-width-handle"
            style={{ left: `calc(50% + ${pageWidth / 2}px - 4px)` }}
            onPointerDown={handleWidthDragStart}
            title={`Content width: ${pageWidth}px — drag to resize`}
          />
        </div>
      </div>

      {editor && <LinkEditor ref={linkEditorRef} editor={editor} />}
      {editor && <PageLinkEditor ref={pageLinkEditorRef} editor={editor} pagesRef={pagesRef} />}

      {editor && outlinePanelOpen && <OutlinePanel editor={editor} />}

      {showImageUploader && editor && (
        <ImageUploader editor={editor} onClose={() => setShowImageUploader(false)} />
      )}
    </div>
  );
}
