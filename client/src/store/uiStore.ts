import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SearchResult } from '../types';

type SaveStatus = 'idle' | 'saving' | 'saved';
type Theme = 'light' | 'dark' | 'system';

interface UIState {
  activeNotebookId: string | null;
  activeSectionId: string | null;
  activePageId: string | null;
  notebookPanelOpen: boolean;
  sectionPanelOpen: boolean;
  outlinePanelOpen: boolean;
  theme: Theme;
  pageWidth: number;
  saveStatus: SaveStatus;
  lastSavedAt: Date | null;
  searchQuery: string;
  searchResults: SearchResult[];
  showSettings: boolean;

  setActiveNotebook: (id: string | null) => void;
  setActiveSection: (id: string | null) => void;
  setActivePage: (id: string | null) => void;
  toggleNotebookPanel: () => void;
  toggleSectionPanel: () => void;
  toggleOutlinePanel: () => void;
  setTheme: (theme: Theme) => void;
  setPageWidth: (w: number) => void;
  setSaveStatus: (status: SaveStatus, savedAt?: Date) => void;
  setSearchQuery: (q: string) => void;
  setSearchResults: (results: SearchResult[]) => void;
  setShowSettings: (show: boolean) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      activeNotebookId: null,
      activeSectionId: null,
      activePageId: null,
      notebookPanelOpen: true,
      sectionPanelOpen: true,
      outlinePanelOpen: true,
      theme: 'system',
      pageWidth: 900,
      saveStatus: 'idle',
      lastSavedAt: null,
      searchQuery: '',
      searchResults: [],
      showSettings: false,

      setActiveNotebook: (id) =>
        set({ activeNotebookId: id, activeSectionId: null, activePageId: null }),
      setActiveSection: (id) => set({ activeSectionId: id, activePageId: null }),
      setActivePage: (id) => set({ activePageId: id }),
      toggleNotebookPanel: () => set((s) => ({ notebookPanelOpen: !s.notebookPanelOpen })),
      toggleSectionPanel: () => set((s) => ({ sectionPanelOpen: !s.sectionPanelOpen })),
      toggleOutlinePanel: () => set((s) => ({ outlinePanelOpen: !s.outlinePanelOpen })),
      setTheme: (theme) => set({ theme }),
      setPageWidth: (pageWidth) => set({ pageWidth: Math.max(480, Math.min(1600, pageWidth)) }),
      setSaveStatus: (status, savedAt) =>
        set({ saveStatus: status, lastSavedAt: savedAt ?? null }),
      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setSearchResults: (searchResults) => set({ searchResults }),
      setShowSettings: (showSettings) => set({ showSettings }),
    }),
    {
      name: 'notevault-ui',
      partialize: (s) => ({
        theme: s.theme,
        pageWidth: s.pageWidth,
        notebookPanelOpen: s.notebookPanelOpen,
        sectionPanelOpen: s.sectionPanelOpen,
        outlinePanelOpen: s.outlinePanelOpen,
        activeNotebookId: s.activeNotebookId,
        activeSectionId: s.activeSectionId,
        activePageId: s.activePageId,
      }),
    }
  )
);
