import { Router, Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import archiver from 'archiver';
import fs from 'fs';
import {
  readUserIndex,
  readUserNotebook,
  writeUserNotebook,
  deleteUserNotebook,
  getAllSections,
  searchUserNotebook,
  generatePageHTML,
  getUserImagesPath,
} from '../services/fileService';
import { Notebook, Section, SectionGroup, Page } from '../types';

export const notebooksRouter = Router();

const wrap =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res, next).catch(next);

// GET /notebooks
notebooksRouter.get(
  '/',
  wrap(async (req, res) => {
    const index = readUserIndex(req.userId!);
    res.json(index.notebooks);
  })
);

// POST /notebooks
notebooksRouter.post(
  '/',
  wrap(async (req, res) => {
    const { title, color = '#4f46e5' } = req.body as { title: string; color?: string };
    const now = new Date().toISOString();
    const notebook: Notebook = {
      id: uuidv4(),
      title,
      color,
      createdAt: now,
      updatedAt: now,
      sectionGroups: [],
      sections: [],
    };
    writeUserNotebook(req.userId!, notebook);
    res.status(201).json(notebook);
  })
);

// GET /notebooks/:id
notebooksRouter.get(
  '/:id',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    res.json(notebook);
  })
);

// PUT /notebooks/:id
notebooksRouter.put(
  '/:id',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const { title, color } = req.body as { title?: string; color?: string };
    if (title !== undefined) notebook.title = title;
    if (color !== undefined) notebook.color = color;
    notebook.updatedAt = new Date().toISOString();
    writeUserNotebook(req.userId!, notebook);
    res.json(notebook);
  })
);

// DELETE /notebooks/:id
notebooksRouter.delete(
  '/:id',
  wrap(async (req, res) => {
    deleteUserNotebook(req.userId!, req.params.id);
    res.status(204).send();
  })
);

// GET /notebooks/:id/search?q=...
notebooksRouter.get(
  '/:id/search',
  wrap(async (req, res) => {
    const query = String(req.query.q || '');
    if (!query.trim()) { res.json([]); return; }
    res.json(searchUserNotebook(req.userId!, req.params.id, query));
  })
);

// GET /notebooks/:id/export
notebooksRouter.get(
  '/:id/export',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${notebook.title}.zip"`);

    const archive = archiver('zip', { zlib: { level: 6 } });
    archive.pipe(res);

    for (const { section } of getAllSections(notebook)) {
      for (const page of section.pages) {
        const html = generatePageHTML(page.title, section.title, notebook.title, page.content);
        const safeName = page.title.replace(/[^a-z0-9]/gi, '_');
        const safeSection = section.title.replace(/[^a-z0-9]/gi, '_');
        archive.append(html, { name: `${safeSection}/${safeName}.html` });
      }
    }

    const imagesDir = getUserImagesPath(req.userId!);
    if (fs.existsSync(imagesDir)) {
      archive.directory(imagesDir, 'images');
    }

    await archive.finalize();
  })
);

// ─── Sections ───────────────────────────────────────────────────────────────

// POST /notebooks/:id/sections
notebooksRouter.post(
  '/:id/sections',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const { title, color = '#6366f1' } = req.body as { title: string; color?: string };
    const now = new Date().toISOString();
    const section: Section = {
      id: uuidv4(),
      title,
      color,
      createdAt: now,
      updatedAt: now,
      pages: [],
    };
    notebook.sections.push(section);
    notebook.updatedAt = now;
    writeUserNotebook(req.userId!, notebook);
    res.status(201).json(section);
  })
);

// PUT /notebooks/:id/sections/reorder
notebooksRouter.put(
  '/:id/sections/reorder',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const { sectionIds } = req.body as { sectionIds: string[] };
    const map = new Map(notebook.sections.map((s) => [s.id, s]));
    notebook.sections = sectionIds.map((id) => map.get(id)!).filter(Boolean);
    notebook.updatedAt = new Date().toISOString();
    writeUserNotebook(req.userId!, notebook);
    res.json({ ok: true });
  })
);

// PUT /notebooks/:id/sections/:sectionId
notebooksRouter.put(
  '/:id/sections/:sectionId',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const { title, color } = req.body as { title?: string; color?: string };
    const section = findSection(notebook, req.params.sectionId);
    if (!section) { res.status(404).json({ error: 'Section not found' }); return; }
    if (title !== undefined) section.title = title;
    if (color !== undefined) section.color = color;
    section.updatedAt = new Date().toISOString();
    notebook.updatedAt = section.updatedAt;
    writeUserNotebook(req.userId!, notebook);
    res.json(section);
  })
);

// DELETE /notebooks/:id/sections/:sectionId
notebooksRouter.delete(
  '/:id/sections/:sectionId',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    notebook.sections = notebook.sections.filter((s) => s.id !== req.params.sectionId);
    for (const sg of notebook.sectionGroups) {
      sg.sections = sg.sections.filter((s) => s.id !== req.params.sectionId);
    }
    notebook.updatedAt = new Date().toISOString();
    writeUserNotebook(req.userId!, notebook);
    res.status(204).send();
  })
);

// POST /notebooks/:id/section-groups
notebooksRouter.post(
  '/:id/section-groups',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const { title, color = '#8b5cf6' } = req.body as { title: string; color?: string };
    const now = new Date().toISOString();
    const group: SectionGroup = {
      id: uuidv4(),
      title,
      color,
      createdAt: now,
      updatedAt: now,
      sections: [],
    };
    notebook.sectionGroups.push(group);
    notebook.updatedAt = now;
    writeUserNotebook(req.userId!, notebook);
    res.status(201).json(group);
  })
);

// PUT /notebooks/:id/section-groups/:groupId
notebooksRouter.put(
  '/:id/section-groups/:groupId',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const group = notebook.sectionGroups.find((g) => g.id === req.params.groupId);
    if (!group) { res.status(404).json({ error: 'Group not found' }); return; }
    const { title, color } = req.body as { title?: string; color?: string };
    if (title !== undefined) group.title = title;
    if (color !== undefined) group.color = color;
    group.updatedAt = new Date().toISOString();
    notebook.updatedAt = group.updatedAt;
    writeUserNotebook(req.userId!, notebook);
    res.json(group);
  })
);

// ─── Pages ───────────────────────────────────────────────────────────────────

// POST /notebooks/:id/sections/:sectionId/pages
notebooksRouter.post(
  '/:id/sections/:sectionId/pages',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const section = findSection(notebook, req.params.sectionId);
    if (!section) { res.status(404).json({ error: 'Section not found' }); return; }
    const { title = 'Untitled Page' } = req.body as { title?: string };
    const now = new Date().toISOString();
    const page: Page = {
      id: uuidv4(),
      title,
      createdAt: now,
      updatedAt: now,
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
      subPages: [],
    };
    section.pages.push(page);
    notebook.updatedAt = now;
    writeUserNotebook(req.userId!, notebook);
    res.status(201).json(page);
  })
);

// PUT /notebooks/:id/sections/:sectionId/pages/reorder
notebooksRouter.put(
  '/:id/sections/:sectionId/pages/reorder',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const section = findSection(notebook, req.params.sectionId);
    if (!section) { res.status(404).json({ error: 'Section not found' }); return; }
    const { pageIds } = req.body as { pageIds: string[] };
    const map = new Map(section.pages.map((p) => [p.id, p]));
    section.pages = pageIds.map((id) => map.get(id)!).filter(Boolean);
    notebook.updatedAt = new Date().toISOString();
    writeUserNotebook(req.userId!, notebook);
    res.json({ ok: true });
  })
);

// POST /notebooks/:id/sections/:sectionId/pages/:pageId/subpages
notebooksRouter.post(
  '/:id/sections/:sectionId/pages/:pageId/subpages',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const section = findSection(notebook, req.params.sectionId);
    if (!section) { res.status(404).json({ error: 'Section not found' }); return; }
    const parent = findPageInList(section.pages, req.params.pageId);
    if (!parent) { res.status(404).json({ error: 'Parent page not found' }); return; }
    const { title = 'Untitled Page' } = req.body as { title?: string };
    const now = new Date().toISOString();
    const page: Page = {
      id: uuidv4(),
      title,
      createdAt: now,
      updatedAt: now,
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
      subPages: [],
    };
    parent.subPages.push(page);
    notebook.updatedAt = now;
    writeUserNotebook(req.userId!, notebook);
    res.status(201).json(page);
  })
);

// GET /notebooks/:id/sections/:sectionId/pages/:pageId
notebooksRouter.get(
  '/:id/sections/:sectionId/pages/:pageId',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const section = findSection(notebook, req.params.sectionId);
    if (!section) { res.status(404).json({ error: 'Section not found' }); return; }
    const page = findPageInList(section.pages, req.params.pageId);
    if (!page) { res.status(404).json({ error: 'Page not found' }); return; }
    res.json(page);
  })
);

// PUT /notebooks/:id/sections/:sectionId/pages/:pageId
notebooksRouter.put(
  '/:id/sections/:sectionId/pages/:pageId',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const section = findSection(notebook, req.params.sectionId);
    if (!section) { res.status(404).json({ error: 'Section not found' }); return; }
    const page = findPageInList(section.pages, req.params.pageId);
    if (!page) { res.status(404).json({ error: 'Page not found' }); return; }
    const { title, content } = req.body as { title?: string; content?: Record<string, unknown> };
    if (title !== undefined) page.title = title;
    if (content !== undefined) page.content = content;
    page.updatedAt = new Date().toISOString();
    notebook.updatedAt = page.updatedAt;
    writeUserNotebook(req.userId!, notebook);
    res.json(page);
  })
);

// DELETE /notebooks/:id/sections/:sectionId/pages/:pageId
notebooksRouter.delete(
  '/:id/sections/:sectionId/pages/:pageId',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const section = findSection(notebook, req.params.sectionId);
    if (!section) { res.status(404).json({ error: 'Section not found' }); return; }
    removePageFromList(section.pages, req.params.pageId);
    notebook.updatedAt = new Date().toISOString();
    writeUserNotebook(req.userId!, notebook);
    res.status(204).send();
  })
);

// PUT /notebooks/:id/sections/:sectionId/pages/:pageId/move
notebooksRouter.put(
  '/:id/sections/:sectionId/pages/:pageId/move',
  wrap(async (req, res) => {
    const notebook = readUserNotebook(req.userId!, req.params.id);
    const fromSection = findSection(notebook, req.params.sectionId);
    if (!fromSection) { res.status(404).json({ error: 'Source section not found' }); return; }
    const { toSectionId } = req.body as { toSectionId: string };
    const toSection = findSection(notebook, toSectionId);
    if (!toSection) { res.status(404).json({ error: 'Target section not found' }); return; }
    const pageIdx = fromSection.pages.findIndex((p) => p.id === req.params.pageId);
    if (pageIdx === -1) { res.status(404).json({ error: 'Page not found' }); return; }
    const [page] = fromSection.pages.splice(pageIdx, 1);
    toSection.pages.push(page);
    notebook.updatedAt = new Date().toISOString();
    writeUserNotebook(req.userId!, notebook);
    res.json(page);
  })
);

// ─── Helpers ─────────────────────────────────────────────────────────────────

function findPageInList(pages: Page[], id: string): Page | undefined {
  for (const p of pages) {
    if (p.id === id) return p;
    const found = findPageInList(p.subPages, id);
    if (found) return found;
  }
  return undefined;
}

function removePageFromList(pages: Page[], id: string): boolean {
  const idx = pages.findIndex((p) => p.id === id);
  if (idx !== -1) { pages.splice(idx, 1); return true; }
  return pages.some((p) => removePageFromList(p.subPages, id));
}

function findSection(notebook: Notebook, sectionId: string): Section | undefined {
  let found = notebook.sections.find((s) => s.id === sectionId);
  if (!found) {
    for (const sg of notebook.sectionGroups) {
      found = sg.sections.find((s) => s.id === sectionId);
      if (found) break;
    }
  }
  return found;
}
