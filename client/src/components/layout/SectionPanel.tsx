import { useUIStore } from '../../store/uiStore';
import { useNotebookStore } from '../../store/notebookStore';
import { SectionList } from '../sidebar/SectionList';
import { PageList } from '../sidebar/PageList';

export function SectionPanel() {
  const { sectionPanelOpen, activeNotebookId, activeSectionId } = useUIStore();
  const { currentNotebook } = useNotebookStore();

  if (!sectionPanelOpen || !currentNotebook) return null;

  const allSections = [
    ...currentNotebook.sections,
    ...currentNotebook.sectionGroups.flatMap((sg) => sg.sections),
  ];

  const activeSection = allSections.find((s) => s.id === activeSectionId) ?? null;

  return (
    <aside className="section-panel">
      <SectionList notebookId={currentNotebook.id} sections={currentNotebook.sections} />
      {currentNotebook.sectionGroups.map((sg) => (
        <div key={sg.id} className="section-group">
          <div className="section-group-title" style={{ borderLeftColor: sg.color }}>
            {sg.title}
          </div>
          <SectionList notebookId={currentNotebook.id} sections={sg.sections} />
        </div>
      ))}
      {activeSection && activeNotebookId && (
        <div className="page-list-container">
          <div className="panel-header">
            <span className="panel-title" style={{ color: activeSection.color }}>
              {activeSection.title}
            </span>
          </div>
          <PageList section={activeSection} notebookId={activeNotebookId} />
        </div>
      )}
    </aside>
  );
}
