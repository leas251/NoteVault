import { create } from 'zustand';
import * as api from '../api/client';
import { Notebook, NotebookSummary, Section, Page } from '../types';

interface NotebookState {
  notebooks: NotebookSummary[];
  currentNotebook: Notebook | null;

  fetchNotebooks: () => Promise<void>;
  loadNotebook: (id: string) => Promise<void>;
  createNotebook: (title: string, color: string) => Promise<Notebook>;
  updateNotebook: (id: string, updates: { title?: string; color?: string }) => Promise<void>;
  deleteNotebook: (id: string) => Promise<void>;

  createSection: (notebookId: string, title: string, color: string) => Promise<Section>;
  updateSection: (
    notebookId: string,
    sectionId: string,
    updates: { title?: string; color?: string }
  ) => Promise<void>;
  deleteSection: (notebookId: string, sectionId: string) => Promise<void>;
  reorderSections: (notebookId: string, sectionIds: string[]) => Promise<void>;

  createPage: (notebookId: string, sectionId: string, title: string) => Promise<Page>;
  createSubPage: (notebookId: string, sectionId: string, parentPageId: string, title: string) => Promise<Page>;
  updatePageMeta: (
    notebookId: string,
    sectionId: string,
    pageId: string,
    title: string
  ) => Promise<void>;
  savePage: (
    notebookId: string,
    sectionId: string,
    pageId: string,
    content: Record<string, unknown>
  ) => Promise<void>;
  deletePage: (notebookId: string, sectionId: string, pageId: string) => Promise<void>;
  movePage: (
    notebookId: string,
    fromSectionId: string,
    pageId: string,
    toSectionId: string
  ) => Promise<void>;
  reorderPages: (notebookId: string, sectionId: string, pageIds: string[]) => Promise<void>;
}

export const useNotebookStore = create<NotebookState>((set, get) => ({
  notebooks: [],
  currentNotebook: null,

  fetchNotebooks: async () => {
    const notebooks = await api.listNotebooks();
    set({ notebooks });
  },

  loadNotebook: async (id) => {
    const notebook = await api.getNotebook(id);
    set({ currentNotebook: notebook });
  },

  createNotebook: async (title, color) => {
    const notebook = await api.createNotebook(title, color);
    await get().fetchNotebooks();
    return notebook;
  },

  updateNotebook: async (id, updates) => {
    await api.updateNotebook(id, updates);
    await get().fetchNotebooks();
    if (get().currentNotebook?.id === id) {
      await get().loadNotebook(id);
    }
  },

  deleteNotebook: async (id) => {
    await api.deleteNotebook(id);
    await get().fetchNotebooks();
    if (get().currentNotebook?.id === id) {
      set({ currentNotebook: null });
    }
  },

  createSection: async (notebookId, title, color) => {
    const section = await api.createSection(notebookId, title, color);
    await get().loadNotebook(notebookId);
    return section;
  },

  updateSection: async (notebookId, sectionId, updates) => {
    await api.updateSection(notebookId, sectionId, updates);
    await get().loadNotebook(notebookId);
  },

  deleteSection: async (notebookId, sectionId) => {
    await api.deleteSection(notebookId, sectionId);
    await get().loadNotebook(notebookId);
  },

  reorderSections: async (notebookId, sectionIds) => {
    await api.reorderSections(notebookId, sectionIds);
    // Optimistic local reorder
    const nb = get().currentNotebook;
    if (nb) {
      const map = new Map(nb.sections.map((s) => [s.id, s]));
      const sorted = sectionIds.map((id) => map.get(id)!).filter(Boolean);
      set({ currentNotebook: { ...nb, sections: sorted } });
    }
  },

  createPage: async (notebookId, sectionId, title) => {
    const page = await api.createPage(notebookId, sectionId, title);
    await get().loadNotebook(notebookId);
    return page;
  },

  createSubPage: async (notebookId, sectionId, parentPageId, title) => {
    const page = await api.createSubPage(notebookId, sectionId, parentPageId, title);
    const nb = get().currentNotebook;
    if (nb) {
      const updated = patchPage(nb, sectionId, parentPageId, (p) => ({
        ...p,
        subPages: [...p.subPages, page],
      }));
      set({ currentNotebook: updated });
    }
    return page;
  },

  updatePageMeta: async (notebookId, sectionId, pageId, title) => {
    await api.updatePage(notebookId, sectionId, pageId, { title });
    // Update local state without full reload
    const nb = get().currentNotebook;
    if (!nb) return;
    const updated = patchPage(nb, sectionId, pageId, (p) => ({ ...p, title }));
    set({ currentNotebook: updated });
  },

  savePage: async (notebookId, sectionId, pageId, content) => {
    await api.updatePage(notebookId, sectionId, pageId, { content });
    const nb = get().currentNotebook;
    if (!nb) return;
    const now = new Date().toISOString();
    const updated = patchPage(nb, sectionId, pageId, (p) => ({ ...p, content, updatedAt: now }));
    set({ currentNotebook: updated });
  },

  deletePage: async (notebookId, sectionId, pageId) => {
    await api.deletePage(notebookId, sectionId, pageId);
    await get().loadNotebook(notebookId);
  },

  movePage: async (notebookId, fromSectionId, pageId, toSectionId) => {
    await api.movePage(notebookId, fromSectionId, pageId, toSectionId);
    await get().loadNotebook(notebookId);
  },

  reorderPages: async (notebookId, sectionId, pageIds) => {
    await api.reorderPages(notebookId, sectionId, pageIds);
    const nb = get().currentNotebook;
    if (!nb) return;
    const patchSection = (sections: Section[]) =>
      sections.map((s) => {
        if (s.id !== sectionId) return s;
        const map = new Map(s.pages.map((p) => [p.id, p]));
        return { ...s, pages: pageIds.map((id) => map.get(id)!).filter(Boolean) };
      });
    set({
      currentNotebook: {
        ...nb,
        sections: patchSection(nb.sections),
        sectionGroups: nb.sectionGroups.map((sg) => ({
          ...sg,
          sections: patchSection(sg.sections),
        })),
      },
    });
  },
}));

function patchPagesRecursive(pages: Page[], pageId: string, fn: (p: Page) => Page): Page[] {
  return pages.map((p) => {
    if (p.id === pageId) return fn(p);
    return { ...p, subPages: patchPagesRecursive(p.subPages, pageId, fn) };
  });
}

function patchPage(
  nb: Notebook,
  sectionId: string,
  pageId: string,
  fn: (p: Page) => Page
): Notebook {
  const patchSections = (sections: Section[]) =>
    sections.map((s) => {
      if (s.id !== sectionId) return s;
      return { ...s, pages: patchPagesRecursive(s.pages, pageId, fn) };
    });
  return {
    ...nb,
    sections: patchSections(nb.sections),
    sectionGroups: nb.sectionGroups.map((sg) => ({
      ...sg,
      sections: patchSections(sg.sections),
    })),
  };
}
