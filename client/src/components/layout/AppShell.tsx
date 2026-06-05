import { useEffect } from 'react';
import { useUIStore } from '../../store/uiStore';
import { TopBar } from './TopBar';
import { NotebookPanel } from './NotebookPanel';
import { SectionPanel } from './SectionPanel';
import { PageEditor } from '../editor/PageEditor';
import { useNotebook } from '../../hooks/useNotebook';

export function AppShell() {
  const { theme } = useUIStore();
  useNotebook();

  // Apply theme class to html element
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else if (theme === 'light') {
      root.classList.remove('dark');
    } else {
      // system
      const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.toggle('dark', dark);
    }
  }, [theme]);

  // Watch system theme changes
  useEffect(() => {
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => {
      document.documentElement.classList.toggle('dark', e.matches);
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [theme]);

  return (
    <div className="app-shell">
      <TopBar />
      <div className="app-body">
        <NotebookPanel />
        <SectionPanel />
        <main className="editor-area">
          <PageEditor />
        </main>
      </div>
    </div>
  );
}
