import { useState, useEffect } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Plus, Trash2, GripVertical, Edit2, ChevronRight, FilePlus } from 'lucide-react';
import { useNotebookStore } from '../../store/notebookStore';
import { useUIStore } from '../../store/uiStore';
import { Page, Section } from '../../types';
import { RenameModal } from '../modals/RenameModal';
import { ConfirmDeleteModal } from '../modals/ConfirmDeleteModal';

// ─── Sub-page item (no DnD, one level only) ──────────────────────────────────

interface SubPageItemProps {
  page: Page;
  isActive: boolean;
  onSelect: () => void;
  onRename: (page: Page) => void;
  onDelete: (page: Page) => void;
}

function SubPageItem({ page, isActive, onSelect, onRename, onDelete }: SubPageItemProps) {
  return (
    <div
      className={`page-item page-item--sub ${isActive ? 'active' : ''}`}
      onClick={onSelect}
    >
      <span className="subpage-indent-line" />
      <span className="page-item-title">{page.title}</span>
      <div className="page-item-actions" onClick={(e) => e.stopPropagation()}>
        <button title="Rename" onClick={() => onRename(page)}><Edit2 size={12} /></button>
        <button title="Delete" onClick={() => onDelete(page)}><Trash2 size={12} /></button>
      </div>
    </div>
  );
}

// ─── Top-level page item (with DnD + sub-page controls) ──────────────────────

interface PageItemProps {
  page: Page;
  notebookId: string;
  sectionId: string;
  isActive: boolean;
  isChildActive: boolean;
  expanded: boolean;
  onSelect: () => void;
  onSelectSub: (id: string) => void;
  onToggleExpand: () => void;
  onAddSubPage: () => void;
  onRename: (page: Page) => void;
  onDelete: (page: Page) => void;
  onRenameSub: (page: Page) => void;
  onDeleteSub: (page: Page) => void;
  activePageId: string | null;
}

function PageItem({
  page, isActive, isChildActive, expanded,
  onSelect, onSelectSub, onToggleExpand, onAddSubPage,
  onRename, onDelete, onRenameSub, onDeleteSub, activePageId,
}: PageItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: page.id,
  });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };
  const hasSubPages = page.subPages.length > 0;

  return (
    <div ref={setNodeRef} style={style}>
      <div className={`page-item ${isActive || isChildActive ? 'active' : ''}`} onClick={onSelect}>
        <button
          className={`page-expand-btn ${hasSubPages ? 'visible' : ''}`}
          onClick={(e) => { e.stopPropagation(); if (hasSubPages) onToggleExpand(); }}
          title={expanded ? 'Collapse' : 'Expand'}
        >
          <ChevronRight
            size={11}
            style={{ transform: expanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }}
          />
        </button>
        <span className="drag-handle" {...attributes} {...listeners} onClick={(e) => e.stopPropagation()}>
          <GripVertical size={12} />
        </span>
        <span className="page-item-title">{page.title}</span>
        <div className="page-item-actions" onClick={(e) => e.stopPropagation()}>
          <button title="Add sub-page" onClick={onAddSubPage}><FilePlus size={12} /></button>
          <button title="Rename" onClick={() => onRename(page)}><Edit2 size={12} /></button>
          <button title="Delete" onClick={() => onDelete(page)}><Trash2 size={12} /></button>
        </div>
      </div>

      {expanded && page.subPages.length > 0 && (
        <div className="subpage-list">
          {page.subPages.map((sub) => (
            <SubPageItem
              key={sub.id}
              page={sub}
              isActive={activePageId === sub.id}
              onSelect={() => onSelectSub(sub.id)}
              onRename={onRenameSub}
              onDelete={onDeleteSub}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── PageList ─────────────────────────────────────────────────────────────────

interface Props {
  section: Section;
  notebookId: string;
}

export function PageList({ section, notebookId }: Props) {
  const { createPage, createSubPage, deletePage, reorderPages, updatePageMeta } = useNotebookStore();
  const { activePageId, setActivePage } = useUIStore();
  const [renaming, setRenaming] = useState<Page | null>(null);
  const [deleting, setDeleting] = useState<Page | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // Auto-expand parent when a sub-page becomes active
  useEffect(() => {
    if (!activePageId) return;
    for (const page of section.pages) {
      if (page.subPages.some((sp) => sp.id === activePageId)) {
        setExpanded((prev) => new Set([...prev, page.id]));
      }
    }
  }, [activePageId, section.pages]);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = section.pages.findIndex((p) => p.id === active.id);
    const newIdx = section.pages.findIndex((p) => p.id === over.id);
    const reordered = arrayMove(section.pages, oldIdx, newIdx);
    await reorderPages(notebookId, section.id, reordered.map((p) => p.id));
  };

  const handleCreate = async () => {
    const page = await createPage(notebookId, section.id, 'Untitled Page');
    setActivePage(page.id);
  };

  const handleAddSubPage = async (parentPage: Page) => {
    setExpanded((prev) => new Set([...prev, parentPage.id]));
    const sub = await createSubPage(notebookId, section.id, parentPage.id, 'Untitled Page');
    setActivePage(sub.id);
  };

  const handleDelete = async (page: Page) => {
    await deletePage(notebookId, section.id, page.id);
    if (activePageId === page.id) setActivePage(null);
    setDeleting(null);
  };

  const handleRename = async (title: string) => {
    if (!renaming) return;
    // Find whether this is a top-level page or sub-page — sectionId is always the same
    await updatePageMeta(notebookId, section.id, renaming.id, title);
    setRenaming(null);
  };

  const toggleExpand = (pageId: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(pageId)) next.delete(pageId);
      else next.add(pageId);
      return next;
    });
  };

  return (
    <div className="page-list">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={section.pages.map((p) => p.id)} strategy={verticalListSortingStrategy}>
          {section.pages.map((page) => (
            <PageItem
              key={page.id}
              page={page}
              notebookId={notebookId}
              sectionId={section.id}
              isActive={activePageId === page.id}
              isChildActive={page.subPages.some((sp) => sp.id === activePageId)}
              expanded={expanded.has(page.id)}
              activePageId={activePageId}
              onSelect={() => setActivePage(page.id)}
              onSelectSub={(id) => setActivePage(id)}
              onToggleExpand={() => toggleExpand(page.id)}
              onAddSubPage={() => void handleAddSubPage(page)}
              onRename={setRenaming}
              onDelete={setDeleting}
              onRenameSub={setRenaming}
              onDeleteSub={setDeleting}
            />
          ))}
        </SortableContext>
      </DndContext>

      <button className="add-page-btn" onClick={handleCreate}>
        <Plus size={13} /> New page
      </button>

      {renaming && (
        <RenameModal
          current={renaming.title}
          label="Page name"
          onConfirm={handleRename}
          onClose={() => setRenaming(null)}
        />
      )}
      {deleting && (
        <ConfirmDeleteModal
          name={deleting.title}
          onConfirm={() => void handleDelete(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
