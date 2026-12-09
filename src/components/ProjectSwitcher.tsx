import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, FolderKanban, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { analyzeSystem } from '../lib/graph';
import type { ProjectRecord } from '../types/turtle';

interface ProjectSwitcherProps {
  projects: ProjectRecord[];
  activeProjectId: string;
  onSelectProject: (projectId: string) => void;
  onOpenNewProject: () => void;
  onDuplicateProject: (projectId: string) => void;
  onRenameActiveProject: () => void;
  onDeleteProject: (projectId: string) => void;
  onImportAsNewProject: () => void;
}

export function ProjectSwitcher({
  projects,
  activeProjectId,
  onSelectProject,
  onOpenNewProject,
  onDuplicateProject,
  onRenameActiveProject,
  onDeleteProject,
  onImportAsNewProject,
}: ProjectSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];

  return (
    <div ref={containerRef} className="tf-project-switcher">
      <button
        type="button"
        className={`tf-project-trigger ${open ? 'open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={`Active project: ${activeProject?.name ?? ''} (click to switch or manage projects)`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <FolderKanban size={13} style={{ color: 'var(--primary, #22c55e)', flexShrink: 0 }} />
        <span className="tf-project-trigger-name">{activeProject?.name ?? 'Select Project'}</span>
        <span className="tf-project-count">{projects.length}</span>
        <ChevronDown
          size={13}
          style={{
            color: 'var(--muted-foreground, #8b949e)',
            flexShrink: 0,
            transform: open ? 'rotate(180deg)' : undefined,
            transition: 'transform 0.14s ease',
          }}
        />
      </button>

      {open && (
        <div className="tf-project-menu" role="listbox" aria-label="Projects">
          <div className="tf-project-menu-head">
            <span>Projects ({projects.length})</span>
            <button
              type="button"
              className="tf-btn tf-btn-primary"
              style={{ padding: '3px 8px' }}
              onClick={() => {
                setOpen(false);
                onOpenNewProject();
              }}
            >
              <Plus size={12} />
              <span>New Project</span>
            </button>
          </div>

          <div className="tf-project-menu-list">
            {projects.map((project) => {
              const isActive = project.id === activeProjectId;
              const linkCount = analyzeSystem(project.system).links.length;
              return (
                <div
                  key={project.id}
                  role="option"
                  aria-selected={isActive}
                  className={`tf-project-row ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    onSelectProject(project.id);
                    setOpen(false);
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, minWidth: 0, flex: 1 }}>
                    <span
                      style={{
                        width: 16,
                        height: 16,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--primary, #22c55e)',
                        marginTop: 1,
                        flexShrink: 0,
                      }}
                    >
                      {isActive && <Check size={14} />}
                    </span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: 'var(--foreground, #e6edf3)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {project.name}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: 'var(--muted-foreground, #8b949e)',
                          fontFamily: 'ui-monospace, monospace',
                          marginTop: 2,
                        }}
                      >
                        {project.system.processes.length} processes · {linkCount} links ·{' '}
                        {project.system.catalog.length} items
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="tf-icon-btn"
                      title="Duplicate project"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateProject(project.id);
                      }}
                    >
                      <Copy size={12} />
                    </button>
                    {projects.length > 1 && (
                      <button
                        type="button"
                        className="tf-icon-btn"
                        style={{ color: 'var(--error, #f87171)' }}
                        title="Delete project"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteProject(project.id);
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="tf-project-menu-foot">
            <button
              type="button"
              className="tf-combo-item"
              onClick={() => {
                setOpen(false);
                onRenameActiveProject();
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Pencil size={12} /> Rename Active Project
              </span>
            </button>
            <button
              type="button"
              className="tf-combo-item"
              onClick={() => {
                setOpen(false);
                onImportAsNewProject();
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Upload size={12} /> Import JSON as New Project
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
