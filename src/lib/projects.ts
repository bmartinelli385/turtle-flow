import {
  createElectronicsManufacturingTemplate,
  createManufacturingTemplate,
  createSystemFromTemplate,
} from '../data/templates';
import type { ProcessSystem, ProjectRecord, TemplateKey } from '../types/turtle';

export const PROJECTS_STORAGE_KEY = 'arachnoshell_projects_v1';
const LEGACY_WORKSPACE_KEYS = ['taranturtle_projects_v1'] as const;
const LEGACY_KEYS = ['taranturtle_v1', 'turtleflow_liam_v1'] as const;

export interface ProjectsWorkspaceState {
  projects: ProjectRecord[];
  activeProjectId: string;
}

export function createProjectId(): string {
  return `proj_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

export function createProjectRecord(
  system: ProcessSystem,
  options?: { id?: string; name?: string; description?: string },
): ProjectRecord {
  const now = new Date().toISOString();
  const resolvedName = options?.name?.trim() || system.systemName || 'Untitled Project';
  return {
    id: options?.id ?? createProjectId(),
    name: resolvedName,
    description: options?.description?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
    system: {
      ...system,
      systemName: resolvedName,
      manualLinks: Array.isArray(system.manualLinks) ? system.manualLinks : [],
    },
  };
}

export function createProjectFromTemplate(
  templateKey: TemplateKey,
  customName?: string,
  description?: string,
): ProjectRecord {
  const baseSystem = createSystemFromTemplate(templateKey);
  return createProjectRecord(baseSystem, {
    name: customName?.trim() || baseSystem.systemName,
    description,
  });
}

function createDefaultWorkspace(): ProjectsWorkspaceState {
  const electronics = createProjectRecord(createElectronicsManufacturingTemplate(), {
    id: 'proj_electronics_mfg',
    description: 'Stages 1–6 PCBA manufacturing workflow + Cross-Stage Rework',
  });
  const cnc = createProjectRecord(createManufacturingTemplate(), {
    id: 'proj_cnc_mfg',
    description: 'IATF 16949 Precision CNC Manufacturing sample workflow',
  });

  return {
    projects: [electronics, cnc],
    activeProjectId: electronics.id,
  };
}

export function loadProjectsWorkspace(): ProjectsWorkspaceState {
  try {
    for (const storageKey of [PROJECTS_STORAGE_KEY, ...LEGACY_WORKSPACE_KEYS]) {
      const raw = localStorage.getItem(storageKey);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Partial<ProjectsWorkspaceState>;
      if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
        const validProjects = parsed.projects.filter(
          (p): p is ProjectRecord =>
            Boolean(
              p &&
                typeof p.id === 'string' &&
                p.system &&
                Array.isArray(p.system.processes) &&
                Array.isArray(p.system.catalog),
            ),
        );
        if (validProjects.length > 0) {
          const activeExists = validProjects.some((p) => p.id === parsed.activeProjectId);
          return {
            projects: validProjects,
            activeProjectId: activeExists ? parsed.activeProjectId! : validProjects[0].id,
          };
        }
      }
    }

    // Migrate legacy single-project state if present alongside the new PCBA Manufacturing project
    for (const key of LEGACY_KEYS) {
      const legacyRaw = localStorage.getItem(key);
      if (!legacyRaw) continue;
      const parsed = JSON.parse(legacyRaw) as Partial<ProcessSystem>;
      if (Array.isArray(parsed.processes) && Array.isArray(parsed.catalog)) {
        const electronics = createProjectRecord(createElectronicsManufacturingTemplate(), {
          id: 'proj_electronics_mfg',
          description: 'Stages 1–6 PCBA manufacturing workflow + Cross-Stage Rework',
        });
        const migrated = createProjectRecord(
          {
            systemName: parsed.systemName || 'Imported Project',
            catalog: parsed.catalog,
            processes: parsed.processes,
            manualLinks: Array.isArray(parsed.manualLinks) ? parsed.manualLinks : [],
          },
          { id: 'proj_migrated' },
        );
        return {
          projects: [electronics, migrated],
          activeProjectId: electronics.id,
        };
      }
    }
  } catch {
    // Fall back to seeded workspace if localStorage is unavailable or malformed.
  }

  return createDefaultWorkspace();
}

export function saveProjectsWorkspace(state: ProjectsWorkspaceState): void {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}
