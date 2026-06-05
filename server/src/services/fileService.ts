import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  Notebook,
  NotebookIndex,
  NotebookSummary,
  Settings,
  SearchResult,
  Section,
  Page,
  User,
} from '../types';

const STORAGE_PATH = process.env.STORAGE_PATH || path.join(os.homedir(), 'Documents', 'NoteVault');

export function getStoragePath(): string {
  return STORAGE_PATH;
}

export function ensureStorageStructure(): void {
  const dirs = [
    STORAGE_PATH,
    path.join(STORAGE_PATH, 'notebooks'),
    path.join(STORAGE_PATH, 'images'),
    path.join(STORAGE_PATH, 'users'),
  ];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const indexPath = path.join(STORAGE_PATH, 'notebooks', 'index.json');
  if (!fs.existsSync(indexPath)) {
    writeFile(indexPath, { notebooks: [] });
  }

  const settingsPath = path.join(STORAGE_PATH, 'settings.json');
  if (!fs.existsSync(settingsPath)) {
    const defaults: Settings = {
      theme: 'system',
      defaultNotebookId: null,
      editorFont: 'sans-serif',
      autoSaveInterval: 1000,
      storagePath: STORAGE_PATH,
    };
    writeFile(settingsPath, defaults);
  }
}

function readFile<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
}

function writeFile(filePath: string, data: unknown): void {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

// ─── User management ────────────────────────────────────────────────────────

const USERS_FILE = () => path.join(STORAGE_PATH, 'users.json');

export function readUsers(): User[] {
  const p = USERS_FILE();
  if (!fs.existsSync(p)) return [];
  return readFile<User[]>(p);
}

export function writeUsers(users: User[]): void {
  writeFile(USERS_FILE(), users);
}

// ─── User-scoped storage ────────────────────────────────────────────────────

export function getUserStoragePath(userId: string): string {
  const resolved = path.resolve(STORAGE_PATH, 'users', userId);
  const root = path.resolve(STORAGE_PATH, 'users');
  if (!resolved.startsWith(root + path.sep) && resolved !== root) {
    throw new Error('Invalid userId: path traversal detected');
  }
  return resolved;
}

export function ensureUserStorageStructure(userId: string): void {
  const userPath = getUserStoragePath(userId);
  const dirs = [userPath, path.join(userPath, 'notebooks'), path.join(userPath, 'images')];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  const indexPath = path.join(userPath, 'notebooks', 'index.json');
  if (!fs.existsSync(indexPath)) {
    writeFile(indexPath, { notebooks: [] });
  }
}

export function getUserImagesPath(userId: string): string {
  return path.join(getUserStoragePath(userId), 'images');
}

// ─── User-scoped notebook operations ────────────────────────────────────────

export function readUserIndex(userId: string): NotebookIndex {
  ensureUserStorageStructure(userId);
  return readFile<NotebookIndex>(
    path.join(getUserStoragePath(userId), 'notebooks', 'index.json')
  );
}

function writeUserIndex(userId: string, index: NotebookIndex): void {
  writeFile(path.join(getUserStoragePath(userId), 'notebooks', 'index.json'), index);
}

export function readUserNotebook(userId: string, id: string): Notebook {
  const userPath = getUserStoragePath(userId);
  const notebookPath = path.resolve(userPath, 'notebooks', `${id}.json`);
  if (!notebookPath.startsWith(userPath + path.sep)) {
    throw new Error('Invalid notebook ID');
  }
  return readFile<Notebook>(notebookPath);
}

export function writeUserNotebook(userId: string, notebook: Notebook): void {
  const userPath = getUserStoragePath(userId);
  ensureUserStorageStructure(userId);
  writeFile(path.join(userPath, 'notebooks', `${notebook.id}.json`), notebook);
  const index = readUserIndex(userId);
  const summary: NotebookSummary = {
    id: notebook.id,
    title: notebook.title,
    color: notebook.color,
    updatedAt: notebook.updatedAt,
    filePath: `notebooks/${notebook.id}.json`,
  };
  const idx = index.notebooks.findIndex((n) => n.id === notebook.id);
  if (idx >= 0) {
    index.notebooks[idx] = summary;
  } else {
    index.notebooks.push(summary);
  }
  writeUserIndex(userId, index);
}

export function deleteUserNotebook(userId: string, id: string): void {
  const userPath = getUserStoragePath(userId);
  const filePath = path.resolve(userPath, 'notebooks', `${id}.json`);
  if (!filePath.startsWith(userPath + path.sep)) {
    throw new Error('Invalid notebook ID');
  }
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  const index = readUserIndex(userId);
  index.notebooks = index.notebooks.filter((n) => n.id !== id);
  writeUserIndex(userId, index);
}

export function searchUserNotebook(userId: string, notebookId: string, query: string): SearchResult[] {
  const notebook = readUserNotebook(userId, notebookId);
  const lq = query.toLowerCase();
  const results: SearchResult[] = [];

  function searchPages(pages: Page[], sectionId: string, sectionTitle: string): void {
    for (const page of pages) {
      const text = extractText(page.content);
      const titleMatch = page.title.toLowerCase().includes(lq);
      const bodyMatch = text.toLowerCase().includes(lq);
      if (titleMatch || bodyMatch) {
        const idx = text.toLowerCase().indexOf(lq);
        const snippet =
          idx >= 0
            ? '...' + text.substring(Math.max(0, idx - 60), idx + 120).trim() + '...'
            : text.substring(0, 120).trim() + '...';
        results.push({ pageId: page.id, pageTitle: page.title, sectionId, sectionTitle, snippet });
      }
      if (page.subPages.length > 0) searchPages(page.subPages, sectionId, sectionTitle);
    }
  }

  for (const { section } of getAllSections(notebook)) {
    searchPages(section.pages, section.id, section.title);
  }
  return results;
}

// ─── Legacy global operations (kept for settings/index routes) ───────────────

export function readIndex(): NotebookIndex {
  return readFile<NotebookIndex>(path.join(STORAGE_PATH, 'notebooks', 'index.json'));
}

export function readNotebook(id: string): Notebook {
  return readFile<Notebook>(path.join(STORAGE_PATH, 'notebooks', `${id}.json`));
}

export function writeNotebook(notebook: Notebook): void {
  writeFile(path.join(STORAGE_PATH, 'notebooks', `${notebook.id}.json`), notebook);
  const index = readIndex();
  const summary: NotebookSummary = {
    id: notebook.id,
    title: notebook.title,
    color: notebook.color,
    updatedAt: notebook.updatedAt,
    filePath: `notebooks/${notebook.id}.json`,
  };
  const idx = index.notebooks.findIndex((n) => n.id === notebook.id);
  if (idx >= 0) {
    index.notebooks[idx] = summary;
  } else {
    index.notebooks.push(summary);
  }
  writeFile(path.join(STORAGE_PATH, 'notebooks', 'index.json'), index);
}

export function deleteNotebook(id: string): void {
  const filePath = path.join(STORAGE_PATH, 'notebooks', `${id}.json`);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  const index = readIndex();
  index.notebooks = index.notebooks.filter((n) => n.id !== id);
  writeFile(path.join(STORAGE_PATH, 'notebooks', 'index.json'), index);
}

export function readSettings(): Settings {
  return readFile<Settings>(path.join(STORAGE_PATH, 'settings.json'));
}

export function writeSettings(settings: Settings): void {
  writeFile(path.join(STORAGE_PATH, 'settings.json'), settings);
}

export function getAllSections(notebook: Notebook): Array<{ section: Section; groupTitle?: string }> {
  const result: Array<{ section: Section; groupTitle?: string }> = [];
  for (const s of notebook.sections) {
    result.push({ section: s });
  }
  for (const sg of notebook.sectionGroups) {
    for (const s of sg.sections) {
      result.push({ section: s, groupTitle: sg.title });
    }
  }
  return result;
}

function extractText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const n = node as Record<string, unknown>;
  if (n.type === 'text') return String(n.text || '');
  const content = n.content;
  if (Array.isArray(content)) {
    return content.map(extractText).join(' ');
  }
  return '';
}

export function searchNotebook(notebookId: string, query: string): SearchResult[] {
  const notebook = readNotebook(notebookId);
  const lq = query.toLowerCase();
  const results: SearchResult[] = [];

  for (const { section } of getAllSections(notebook)) {
    for (const page of section.pages) {
      const text = extractText(page.content);
      const titleMatch = page.title.toLowerCase().includes(lq);
      const bodyMatch = text.toLowerCase().includes(lq);
      if (titleMatch || bodyMatch) {
        const idx = text.toLowerCase().indexOf(lq);
        const snippet =
          idx >= 0
            ? '...' + text.substring(Math.max(0, idx - 60), idx + 120).trim() + '...'
            : text.substring(0, 120).trim() + '...';
        results.push({
          pageId: page.id,
          pageTitle: page.title,
          sectionId: section.id,
          sectionTitle: section.title,
          snippet,
        });
      }
    }
  }
  return results;
}

export function tiptapToHtml(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const n = node as Record<string, unknown>;
  const children = Array.isArray(n.content)
    ? (n.content as unknown[]).map(tiptapToHtml).join('')
    : '';

  function applyMarks(text: string, marks: unknown[]): string {
    let result = text;
    for (const m of marks) {
      if (!m || typeof m !== 'object') continue;
      const mark = m as Record<string, unknown>;
      const attrs = (mark.attrs || {}) as Record<string, unknown>;
      switch (mark.type) {
        case 'bold': result = `<strong>${result}</strong>`; break;
        case 'italic': result = `<em>${result}</em>`; break;
        case 'underline': result = `<u>${result}</u>`; break;
        case 'strike': result = `<s>${result}</s>`; break;
        case 'code': result = `<code>${result}</code>`; break;
        case 'link': result = `<a href="${attrs.href || '#'}">${result}</a>`; break;
        case 'highlight': result = `<mark style="background:${attrs.color || 'yellow'}">${result}</mark>`; break;
        case 'textStyle': {
          const style: string[] = [];
          if (attrs.color) style.push(`color:${attrs.color}`);
          if (attrs.fontSize) style.push(`font-size:${attrs.fontSize}`);
          if (attrs.fontFamily) style.push(`font-family:${attrs.fontFamily}`);
          if (style.length) result = `<span style="${style.join(';')}">${result}</span>`;
          break;
        }
      }
    }
    return result;
  }

  switch (n.type) {
    case 'doc': return children;
    case 'paragraph': return `<p>${children}</p>`;
    case 'heading': return `<h${(n.attrs as Record<string,unknown>)?.level || 1}>${children}</h${(n.attrs as Record<string,unknown>)?.level || 1}>`;
    case 'text': {
      const text = String(n.text || '');
      const marks = Array.isArray(n.marks) ? n.marks : [];
      return applyMarks(escapeHtml(text), marks);
    }
    case 'hardBreak': return '<br />';
    case 'horizontalRule': return '<hr />';
    case 'bulletList': return `<ul>${children}</ul>`;
    case 'orderedList': return `<ol>${children}</ol>`;
    case 'listItem': return `<li>${children}</li>`;
    case 'taskList': return `<ul class="task-list">${children}</ul>`;
    case 'taskItem': {
      const attrs = (n.attrs || {}) as Record<string, unknown>;
      return `<li class="task-item"><input type="checkbox" ${attrs.checked ? 'checked' : ''} />${children}</li>`;
    }
    case 'blockquote': return `<blockquote>${children}</blockquote>`;
    case 'codeBlock': {
      const attrs = (n.attrs || {}) as Record<string, unknown>;
      return `<pre><code class="language-${attrs.language || ''}">${children}</code></pre>`;
    }
    case 'image': {
      const attrs = (n.attrs || {}) as Record<string, unknown>;
      return `<img src="${attrs.src || ''}" alt="${attrs.alt || ''}" />`;
    }
    case 'table': return `<table>${children}</table>`;
    case 'tableRow': return `<tr>${children}</tr>`;
    case 'tableCell': return `<td>${children}</td>`;
    case 'tableHeader': return `<th>${children}</th>`;
    default: return children;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generatePageHTML(
  pageTitle: string,
  sectionTitle: string,
  notebookTitle: string,
  content: unknown
): string {
  const body = tiptapToHtml(content);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(pageTitle)}</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 800px; margin: 40px auto; padding: 0 20px; line-height: 1.6; }
    .breadcrumb { color: #888; font-size: 0.85em; margin-bottom: 24px; }
    h1, h2, h3 { margin-top: 1.5em; }
    pre { background: #f4f4f4; padding: 1em; border-radius: 4px; overflow-x: auto; }
    code { background: #f4f4f4; padding: 2px 4px; border-radius: 2px; }
    blockquote { border-left: 4px solid #ddd; margin: 0; padding-left: 1em; color: #555; }
    table { border-collapse: collapse; width: 100%; }
    td, th { border: 1px solid #ddd; padding: 8px; }
    th { background: #f4f4f4; }
    img { max-width: 100%; height: auto; }
    .task-list { list-style: none; padding-left: 0; }
  </style>
</head>
<body>
  <div class="breadcrumb">${escapeHtml(notebookTitle)} › ${escapeHtml(sectionTitle)}</div>
  <h1>${escapeHtml(pageTitle)}</h1>
  ${body}
</body>
</html>`;
}
