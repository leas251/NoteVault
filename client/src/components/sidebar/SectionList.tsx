import { useState } from 'react';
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
import { Plus, Trash2, Edit2, GripVertical } from 'lucide-react';
import { useNotebookStore } from '../../store/notebookStore';
import { useUIStore } from '../../store/uiStore';
import { Section } from '../../types';
import { SectionModal } from '../modals/SectionModal';
import { ConfirmDeleteModal } from '../modals/ConfirmDeleteModal';

interface SectionItemProps {
  section: Section;
  isActive: boolean;
  onSelect: () => void;
  onEdit: (s: Section) => void;
  onDelete: (s: Section) => void;
}

function SectionItem({ section, isActive, onSelect, onEdit, onDelete }: SectionItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`section-item ${isActive ? 'active' : ''}`}
      onClick={onSelect}
    >
      <button
        className="section-color-dot"
        style={{ background: section.color }}
        onClick={(e) => { e.stopPropagation(); onEdit(section); }}
        title="Change color"
      />
      <span className="drag-handle" {...attributes} {...listeners} onClick={(e) => e.stopPropagation()}>
        <GripVertical size={12} />
      </span>
      <span className="section-item-title">{section.title}</span>
      <div className="section-item-actions" onClick={(e) => e.stopPropagation()}>
        <button title="Edit" onClick={() => onEdit(section)}><Edit2 size={12} /></button>
        <button title="Delete" onClick={() => onDelete(section)}><Trash2 size={12} /></button>
      </div>
    </div>
  );
}

interface Props {
  notebookId: string;
  sections: Section[];
}

export function SectionList({ notebookId, sections }: Props) {
  const { createSection, updateSection, deleteSection, reorderSections } = useNotebookStore();
  const { activeSectionId, setActiveSection, setActivePage } = useUIStore();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Section | null>(null);
  const [deleting, setDeleting] = useState<Section | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = sections.findIndex((s) => s.id === active.id);
    const newIdx = sections.findIndex((s) => s.id === over.id);
    const reordered = arrayMove(sections, oldIdx, newIdx);
    await reorderSections(notebookId, reordered.map((s) => s.id));
  };

  const handleCreate = async (title: string, color: string) => {
    const section = await createSection(notebookId, title, color);
    setActiveSection(section.id);
    setActivePage(null);
    setCreating(false);
  };

  const handleEdit = async (title: string, color: string) => {
    if (!editing) return;
    await updateSection(notebookId, editing.id, { title, color });
    setEditing(null);
  };

  const handleDelete = async (section: Section) => {
    await deleteSection(notebookId, section.id);
    if (activeSectionId === section.id) {
      setActiveSection(null);
      setActivePage(null);
    }
    setDeleting(null);
  };

  return (
    <div className="section-list">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          {sections.map((section) => (
            <SectionItem
              key={section.id}
              section={section}
              isActive={activeSectionId === section.id}
              onSelect={() => { setActiveSection(section.id); setActivePage(null); }}
              onEdit={setEditing}
              onDelete={setDeleting}
            />
          ))}
        </SortableContext>
      </DndContext>

      <button className="add-section-btn" onClick={() => setCreating(true)}>
        <Plus size={13} /> New section
      </button>

      {creating && (
        <SectionModal onConfirm={handleCreate} onClose={() => setCreating(false)} />
      )}
      {editing && (
        <SectionModal
          initial={{ title: editing.title, color: editing.color }}
          onConfirm={handleEdit}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmDeleteModal
          name={deleting.title}
          onConfirm={() => handleDelete(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
