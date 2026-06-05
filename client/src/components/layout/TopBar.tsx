import { useRef, useState, useEffect, useCallback } from 'react';
import { Menu, Search, Plus, Settings, Download, Check, Loader2, X, PanelRight } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { useNotebookStore } from '../../store/notebookStore';
import { usePage } from '../../hooks/usePage';
import { searchNotebook, exportNotebook } from '../../api/client';
import { SearchResult } from '../../types';
import { SettingsModal } from '../modals/SettingsModal';
import { UserMenu } from './UserMenu';

export function TopBar() {
  const {
    toggleNotebookPanel,
    toggleSectionPanel,
    toggleOutlinePanel,
    activeNotebookId,
    activeSectionId,
    activePageId,
    setActivePage,
    setActiveSection,
    saveStatus,
    lastSavedAt,
    showSettings,
    setShowSettings,
  } = useUIStore();

  const { currentNotebook } = useNotebookStore();
  const { activeSection, activePage } = usePage();
  const { createPage } = useNotebookStore();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>();

  // Ctrl+F focuses search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Ctrl+N new page
  useEffect(() => {
    const handler = async (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'n') {
        e.preventDefault();
        if (activeNotebookId && activeSectionId) {
          const page = await createPage(activeNotebookId, activeSectionId, 'Untitled Page');
          setActivePage(page.id);
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [activeNotebookId, activeSectionId, createPage, setActivePage]);

  const doSearch = useCallback(
    async (q: string) => {
      if (!activeNotebookId || !q.trim()) { setResults([]); return; }
      setSearching(true);
      try {
        const res = await searchNotebook(activeNotebookId, q);
        setResults(res);
        setShowResults(true);
      } finally {
        setSearching(false);
      }
    },
    [activeNotebookId]
  );

  const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const q = e.target.value;
    setQuery(q);
    clearTimeout(searchTimer.current);
    if (q.trim()) {
      searchTimer.current = setTimeout(() => doSearch(q), 300);
    } else {
      setResults([]);
      setShowResults(false);
    }
  };

  const handleResultClick = (result: SearchResult) => {
    setActiveSection(result.sectionId);
    setActivePage(result.pageId);
    setQuery('');
    setShowResults(false);
  };

  const handleExport = async () => {
    if (!activeNotebookId || !currentNotebook) return;
    const blob = await exportNotebook(activeNotebookId);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentNotebook.title}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleNewPage = async () => {
    if (!activeNotebookId || !activeSectionId) return;
    const page = await createPage(activeNotebookId, activeSectionId, 'Untitled Page');
    setActivePage(page.id);
  };

  const SaveIndicator = () => {
    if (saveStatus === 'saving') return <span className="save-indicator saving"><Loader2 size={13} className="spin" /> Saving…</span>;
    if (saveStatus === 'saved' && lastSavedAt) {
      const t = new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return <span className="save-indicator saved"><Check size={13} /> Saved {t}</span>;
    }
    return null;
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="icon-btn" onClick={toggleNotebookPanel} title="Toggle notebook panel">
          <Menu size={18} />
        </button>
        <span className="app-name">NoteVault</span>
        {currentNotebook && (
          <nav className="breadcrumb">
            <span
              className="breadcrumb-item clickable"
              onClick={toggleSectionPanel}
              title="Toggle section panel"
            >
              {currentNotebook.title}
            </span>
            {activeSection && <><span className="breadcrumb-sep">›</span><span className="breadcrumb-item">{activeSection.title}</span></>}
            {activePage && <><span className="breadcrumb-sep">›</span><span className="breadcrumb-item">{activePage.title}</span></>}
          </nav>
        )}
      </div>

      <div className="topbar-center">
        <div className="search-wrap">
          <Search size={14} className="search-icon" />
          <input
            ref={searchRef}
            className="search-input"
            placeholder="Search pages… (Ctrl+F)"
            value={query}
            onChange={handleQueryChange}
            onFocus={() => query && setShowResults(true)}
            onBlur={() => setTimeout(() => setShowResults(false), 200)}
          />
          {searching && <Loader2 size={13} className="spin search-spinner" />}
          {query && <button className="search-clear" onClick={() => { setQuery(''); setShowResults(false); }}><X size={13} /></button>}

          {showResults && results.length > 0 && (
            <div className="search-results">
              {results.map((r) => (
                <div key={r.pageId} className="search-result-item" onMouseDown={() => handleResultClick(r)}>
                  <div className="search-result-title">{r.pageTitle}</div>
                  <div className="search-result-meta">{r.sectionTitle}</div>
                  <div className="search-result-snippet">{r.snippet}</div>
                </div>
              ))}
            </div>
          )}
          {showResults && results.length === 0 && query && !searching && (
            <div className="search-results">
              <div className="search-empty">No results for "{query}"</div>
            </div>
          )}
        </div>
      </div>

      <div className="topbar-right">
        <SaveIndicator />
        <button className="icon-btn" title="New page (Ctrl+N)" onClick={handleNewPage} disabled={!activeSectionId}>
          <Plus size={16} />
        </button>
        {currentNotebook && (
          <button className="icon-btn" title="Export notebook" onClick={handleExport}>
            <Download size={16} />
          </button>
        )}
        <button className="icon-btn" title="Settings" onClick={() => setShowSettings(true)}>
          <Settings size={16} />
        </button>
        <button className="icon-btn" title="Toggle outline panel" onClick={toggleOutlinePanel}>
          <PanelRight size={16} />
        </button>
        <UserMenu />
      </div>

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </header>
  );
}
