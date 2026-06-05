export interface User {
  id: string;
  username: string;
  displayName: string;
  passwordHash: string;
  isAdmin: boolean;
  createdAt: string;
  lastLoginAt: string;
}

export interface NotebookSummary {
  id: string;
  title: string;
  color: string;
  updatedAt: string;
  filePath: string;
}

export interface NotebookIndex {
  notebooks: NotebookSummary[];
}

export interface SectionGroup {
  id: string;
  title: string;
  color: string;
  createdAt: string;
  updatedAt: string;
  sections: Section[];
}

export interface Section {
  id: string;
  title: string;
  color: string;
  createdAt: string;
  updatedAt: string;
  pages: Page[];
}

export interface Page {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  content: Record<string, unknown>;
  subPages: Page[];
}

export interface Notebook {
  id: string;
  title: string;
  color: string;
  createdAt: string;
  updatedAt: string;
  sectionGroups: SectionGroup[];
  sections: Section[];
}

export interface Settings {
  theme: 'light' | 'dark' | 'system';
  defaultNotebookId: string | null;
  editorFont: 'serif' | 'sans-serif' | 'monospace';
  autoSaveInterval: number;
  storagePath: string;
}

export interface SearchResult {
  pageId: string;
  pageTitle: string;
  sectionId: string;
  sectionTitle: string;
  snippet: string;
}

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}
