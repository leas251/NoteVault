# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**NoteVault** is a local-first, OneNote-style notebook web application. It uses a thin Express backend for JSON file persistence and a React frontend for rich-text editing. All data lives in `storage/` as JSON files — no database, no cloud sync.

## Development Commands

```bash
# Run both server and client in parallel (from repo root)
npm run dev

# Run individually
npm run dev:server
npm run dev:client

# Build both workspaces
npm run build

# Lint all workspaces
npm run lint
```

The server runs on **port 3001**, the Vite dev server on **port 5173**.

### Docker Workflow

```bash
# 1. Start the dev stack (after scaffolding)
docker-compose up app

# 2. Rebuild after dependency changes
docker-compose up --build app

# 3. Stop and remove volumes
docker-compose down -v
```

Environment variables used by the app container:
- `PORT=3001`
- `STORAGE_PATH=/app/storage`
- `VITE_API_URL=http://localhost:3001/api`
- `CLIENT_ORIGIN=http://localhost:5173`

## Architecture

This is an **npm workspaces monorepo** with two packages: `client/` and `server/`.

### Backend (`server/src/`)

Express REST API with a flat file-service layer — no ORM, no DB. All reads/writes go through `services/fileService.ts`, which operates on `storage/notebooks/<id>.json` files and `storage/notebooks/index.json`.

API base: `http://localhost:3001/api`

Route modules:
- `routes/notebooks.ts` — CRUD on notebooks + export endpoint
- `routes/sections.ts` — sections and section groups within a notebook
- `routes/pages.ts` — pages within a section, including move-between-sections
- `routes/images.ts` — Multer upload to `storage/images/`, static serving

### Frontend (`client/src/`)

Three-panel layout managed by `components/layout/AppShell.tsx`:
- **Left panel** (`NotebookPanel.tsx`, ~220px, collapsible): notebook list
- **Middle panel** (`SectionPanel.tsx`, ~240px, collapsible): sections (color-coded tabs) + page list
- **Right panel** (`PageEditor.tsx`, flex): TipTap rich-text editor

State is split across two Zustand stores:
- `store/notebookStore.ts` — notebooks, sections, pages data
- `store/uiStore.ts` — active notebook/section/page, panel collapse state

All backend calls go through `api/client.ts` (Axios wrapper).

### Data Model

Each notebook is one file at `storage/notebooks/<uuid>.json`. The hierarchy is:

```
Notebook → SectionGroup (optional) → Section → Page → SubPage (1 level max)
```

Page `content` is a **TipTap JSON document** (ProseMirror AST). Settings are stored in `storage/settings.json`.

### TipTap Editor

The editor (`components/editor/PageEditor.tsx`) uses these extensions:
- Formatting: Bold, Italic, Underline, Strikethrough, Color, Highlight, Superscript, Subscript, FontFamily, FontSize (custom)
- Structure: Headings H1–H6, BulletList, OrderedList, TaskList, Blockquote, HorizontalRule
- Rich blocks: Table (with TableRow/Cell/Header), Image, CodeBlockLowlight, Mathematics (KaTeX)
- References: Link, internal `[[PageName]]` page links (custom suggestion extension), Footnotes (custom)
- Other: Callout/InfoBox (custom), TableOfContents, Placeholder, CharacterCount

Auto-save uses a debounced `PUT /notebooks/:id/sections/:sectionId/pages/:pageId` triggered from `hooks/useAutoSave.ts` on TipTap's `onUpdate`. `Ctrl+S`/`Cmd+S` triggers an immediate save.

### Drag & Drop

Page and section reordering uses `@dnd-kit/core` + `@dnd-kit/sortable`. Add DnD last — it touches `SectionList.tsx`, `PageList.tsx`, and the section panel layout.

## Implementation Order (from SPEC.md)

1. Backend: Express + fileService + all routes
2. Frontend scaffold: Vite + React + Tailwind + 3-panel layout
3. Notebook tree: fetch/render, CRUD from UI
4. TipTap integration: basic formatting first, then tables/images/task lists
5. Auto-save (`useAutoSave` hook)
6. Drag-and-drop (last — touches many components)
7. Internal links (`[[...]]` custom TipTap suggestion extension)

See `SPEC.md` for the full acceptance criteria checklist and all REST API endpoints.

## Development Rules

### Keep README.md up to date
After every change that affects features, behaviour, configuration, or project structure, update `README.md` to reflect the new state. Do not document things that were removed, and do not leave features undocumented.

### Backward compatibility
All changes must be backward compatible with existing stored data:
- **JSON storage**: never remove or rename fields that are written to `storage/`. Add new optional fields with sensible defaults; existing notebooks must load without errors or data loss after any change.
- **API**: do not remove or change the shape of existing endpoints. New endpoints are fine; breaking existing ones is not.
- **TipTap extensions**: new node/mark attributes must have a `default` so documents that predate the attribute still parse correctly. Never change the `name` of an existing extension node or mark.
