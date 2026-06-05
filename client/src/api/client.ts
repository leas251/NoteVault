import axios from 'axios';
import { Notebook, NotebookSummary, Section, Page, Settings, SearchResult, User } from '../types';
import { useAuthStore } from '../store/authStore';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

// Redirect to /login on unexpected 401s (not from auth routes)
api.interceptors.response.use(
  (r) => r,
  (error) => {
    const url: string = error.config?.url ?? '';
    const isAuthRoute = url.startsWith('/auth');
    if (error.response?.status === 401 && !isAuthRoute) {
      useAuthStore.getState().logout();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth
export const getMe = () => api.get<User>('/auth/me').then((r) => r.data);
export const login = (username: string, password: string) =>
  api.post<User>('/auth/login', { username, password }).then((r) => r.data);
export const logout = () => api.post('/auth/logout');
export const setupAdmin = (token: string, username: string, displayName: string, password: string) =>
  api.post<User>('/auth/setup', { token, username, displayName, password }).then((r) => r.data);
export const changePassword = (currentPassword: string, newPassword: string) =>
  api.put('/auth/password', { currentPassword, newPassword });

// Admin
export const listUsers = () =>
  api.get<(User & { createdAt: string; lastLoginAt: string; isAdmin: boolean })[]>('/admin/users').then((r) => r.data);
export const createUser = (username: string, displayName: string, password: string) =>
  api.post<User>('/admin/users', { username, displayName, password }).then((r) => r.data);
export const deleteUser = (id: string) => api.delete(`/admin/users/${id}`);

// Notebooks
export const listNotebooks = () => api.get<NotebookSummary[]>('/notebooks').then((r) => r.data);
export const getNotebook = (id: string) => api.get<Notebook>(`/notebooks/${id}`).then((r) => r.data);
export const createNotebook = (title: string, color: string) =>
  api.post<Notebook>('/notebooks', { title, color }).then((r) => r.data);
export const updateNotebook = (id: string, updates: { title?: string; color?: string }) =>
  api.put<Notebook>(`/notebooks/${id}`, updates).then((r) => r.data);
export const deleteNotebook = (id: string) => api.delete(`/notebooks/${id}`);
export const searchNotebook = (id: string, q: string) =>
  api.get<SearchResult[]>(`/notebooks/${id}/search`, { params: { q } }).then((r) => r.data);
export const exportNotebook = (id: string) =>
  api.get(`/notebooks/${id}/export`, { responseType: 'blob' }).then((r) => r.data as Blob);

// Sections
export const createSection = (notebookId: string, title: string, color: string) =>
  api.post<Section>(`/notebooks/${notebookId}/sections`, { title, color }).then((r) => r.data);
export const updateSection = (
  notebookId: string,
  sectionId: string,
  updates: { title?: string; color?: string }
) => api.put<Section>(`/notebooks/${notebookId}/sections/${sectionId}`, updates).then((r) => r.data);
export const deleteSection = (notebookId: string, sectionId: string) =>
  api.delete(`/notebooks/${notebookId}/sections/${sectionId}`);
export const reorderSections = (notebookId: string, sectionIds: string[]) =>
  api.put(`/notebooks/${notebookId}/sections/reorder`, { sectionIds });

export const createSectionGroup = (notebookId: string, title: string, color: string) =>
  api.post(`/notebooks/${notebookId}/section-groups`, { title, color }).then((r) => r.data);

// Pages
export const createPage = (notebookId: string, sectionId: string, title: string) =>
  api
    .post<Page>(`/notebooks/${notebookId}/sections/${sectionId}/pages`, { title })
    .then((r) => r.data);
export const updatePage = (
  notebookId: string,
  sectionId: string,
  pageId: string,
  updates: { title?: string; content?: Record<string, unknown> }
) =>
  api
    .put<Page>(`/notebooks/${notebookId}/sections/${sectionId}/pages/${pageId}`, updates)
    .then((r) => r.data);
export const deletePage = (notebookId: string, sectionId: string, pageId: string) =>
  api.delete(`/notebooks/${notebookId}/sections/${sectionId}/pages/${pageId}`);
export const movePage = (
  notebookId: string,
  fromSectionId: string,
  pageId: string,
  toSectionId: string
) =>
  api.put(`/notebooks/${notebookId}/sections/${fromSectionId}/pages/${pageId}/move`, {
    toSectionId,
  });
export const reorderPages = (notebookId: string, sectionId: string, pageIds: string[]) =>
  api.put(`/notebooks/${notebookId}/sections/${sectionId}/pages/reorder`, { pageIds });
export const createSubPage = (notebookId: string, sectionId: string, parentPageId: string, title: string) =>
  api.post<Page>(`/notebooks/${notebookId}/sections/${sectionId}/pages/${parentPageId}/subpages`, { title }).then((r) => r.data);

// Images
export const uploadImage = async (file: File): Promise<string> => {
  const form = new FormData();
  form.append('image', file);
  const res = await api.post<{ url: string }>('/images/upload', form);
  return res.data.url;
};

// Settings
export const getSettings = () => api.get<Settings>('/settings').then((r) => r.data);
export const updateSettings = (updates: Partial<Settings>) =>
  api.put<Settings>('/settings', updates).then((r) => r.data);
