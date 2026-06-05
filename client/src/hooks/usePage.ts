import { useNotebookStore } from '../store/notebookStore';
import { useUIStore } from '../store/uiStore';
import { Page, Section } from '../types';

function findPageById(pages: Page[], id: string): Page | null {
  for (const p of pages) {
    if (p.id === id) return p;
    const found = findPageById(p.subPages, id);
    if (found) return found;
  }
  return null;
}

export function usePage() {
  const { currentNotebook } = useNotebookStore();
  const { activeSectionId, activePageId } = useUIStore();

  const allSections: Section[] = currentNotebook
    ? [
        ...currentNotebook.sections,
        ...currentNotebook.sectionGroups.flatMap((sg) => sg.sections),
      ]
    : [];

  const activeSection = allSections.find((s) => s.id === activeSectionId) ?? null;
  const activePage: Page | null =
    activeSection && activePageId ? findPageById(activeSection.pages, activePageId) : null;

  return { activeSection, activePage, allSections };
}
