import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ReactFlowProvider, type Viewport } from '@xyflow/react';
import type { Firestore } from 'firebase/firestore';
import {
  AlertTriangle,
  BookOpen,
  Cable,
  Cloud,
  CloudOff,
  Download,
  EllipsisVertical,
  FileText,
  Flame,
  GitBranch,
  Hexagon,
  LayoutGrid,
  Loader2,
  Network,
  PanelLeft,
  Plus,
  Redo2,
  Search,
  Table2,
  Undo2,
  Upload,
  Workflow,
} from 'lucide-react';
import { ConnectorModal } from './components/ConnectorModal';
import { FirebaseModal } from './components/FirebaseModal';
import { FlowCanvas } from './components/FlowCanvas';
import { FullTurtleView } from './components/FullTurtleView';
import { GranularFlowchartView } from './components/GranularFlowchartView';
import { LeftSidebar } from './components/LeftSidebar';
import { ProjectSwitcher } from './components/ProjectSwitcher';
import { QuickSearchModal } from './components/QuickSearchModal';
import { SystemModals } from './components/SystemModals';
import { TurtleInspectorDrawer } from './components/TurtleInspectorDrawer';
import { UsageMatrixView } from './components/UsageMatrixView';
import { TEMPLATE_CATALOG } from './data/templates';
import {
  formatFirestoreError,
  pullWorkspaceFromCloud,
  pushWorkspaceToCloud,
  subscribeToCloudWorkspace,
  type CloudSyncStatus,
} from './lib/cloudSync';
import {
  clearFirebaseConfig,
  getOrInitFirestore,
  loadFirebaseConfig,
  saveFirebaseConfig,
  teardownFirebase,
  type FirebaseWebConfig,
  type LoadedFirebaseConfig,
} from './lib/firebase';
import {
  cleanupGranularLayoutOnDeleteProcess,
  remapGranularLayoutOnDelete,
  remapGranularLayoutOnInsert,
  remapGranularLayoutOnMove,
  remapGranularLayoutOnTransfer,
} from './lib/granularFlowchart';
import { analyzeSystem, getCatalogUsage } from './lib/graph';
import {
  createProjectFromTemplate,
  createProjectRecord,
  loadProjectsWorkspace,
  saveProjectsWorkspace,
  type ProjectsWorkspaceState,
} from './lib/projects';
import {
  CATEGORY_META,
  fieldToCategory,
  nonIoCategoryToField,
  type ActiveModal,
  type AutoLinkDeleteDraft,
  type CatalogCategory,
  type ConnectorDraft,
  type FlowViewMode,
  type GranularLayoutState,
  type ManualLink,
  type NewProcessDraft,
  type NodeShowMode,
  type ProcessStep,
  type ProcessSystem,
  type TemplateKey,
  type TurtleLegField,
  type UtilCategoryFilter,
  type UtilSortMode,
  type UtilizationViewMode,
  type WeaveConnectionParams,
  type WorkspaceMode,
} from './types/turtle';

function createId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

const MAX_HISTORY = 60;

interface ProjectHistoryStack {
  past: ProcessSystem[];
  future: ProcessSystem[];
}

interface EditorHistoryState {
  workspace: ProjectsWorkspaceState;
  historyByProject: Record<string, ProjectHistoryStack>;
}

export function App() {
  const [editorState, setEditorState] = useState<EditorHistoryState>(() => ({
    workspace: loadProjectsWorkspace(),
    historyByProject: {},
  }));

  const workspace = editorState.workspace;
  const editorStateRef = useRef(editorState);
  editorStateRef.current = editorState;
  const lastCoalesceRef = useRef<{ projectId: string; key: string; ts: number } | null>(null);

  const setWorkspace = useCallback(
    (
      updater:
        | ProjectsWorkspaceState
        | ((prev: ProjectsWorkspaceState) => ProjectsWorkspaceState),
    ) => {
      lastCoalesceRef.current = null;
      setEditorState((prev) => ({
        ...prev,
        workspace: typeof updater === 'function' ? updater(prev.workspace) : updater,
      }));
    },
    [],
  );

  const activeProject = useMemo(
    () =>
      workspace.projects.find((p) => p.id === workspace.activeProjectId) ?? workspace.projects[0],
    [workspace],
  );
  const system = activeProject.system;

  const activeHistory = editorState.historyByProject[activeProject.id] ?? {
    past: [],
    future: [],
  };
  const canUndo = activeHistory.past.length > 0;
  const canRedo = activeHistory.future.length > 0;

  const setSystem = useCallback(
    (
      updater: ProcessSystem | ((prev: ProcessSystem) => ProcessSystem),
      options?: { coalesceKey?: string },
    ) => {
      const nowMs = Date.now();
      const activeId = editorStateRef.current.workspace.activeProjectId;
      const shouldCoalesce = Boolean(
        options?.coalesceKey &&
          lastCoalesceRef.current &&
          lastCoalesceRef.current.projectId === activeId &&
          lastCoalesceRef.current.key === options.coalesceKey &&
          nowMs - lastCoalesceRef.current.ts < 900,
      );
      lastCoalesceRef.current = options?.coalesceKey
        ? { projectId: activeId, key: options.coalesceKey, ts: nowMs }
        : null;

      setEditorState((prev) => {
        const now = new Date().toISOString();
        const proj = prev.workspace.projects.find((p) => p.id === prev.workspace.activeProjectId);
        if (!proj) return prev;

        const nextSystem = typeof updater === 'function' ? updater(proj.system) : updater;
        if (nextSystem === proj.system) return prev;

        const prevStack = prev.historyByProject[proj.id] ?? { past: [], future: [] };
        const nextPast = shouldCoalesce
          ? prevStack.past
          : [...prevStack.past, structuredClone(proj.system)].slice(-MAX_HISTORY);

        return {
          workspace: {
            ...prev.workspace,
            projects: prev.workspace.projects.map((p) =>
              p.id === proj.id
                ? {
                    ...p,
                    name: nextSystem.systemName || p.name,
                    updatedAt: now,
                    system: nextSystem,
                  }
                : p,
            ),
          },
          historyByProject: {
            ...prev.historyByProject,
            [proj.id]: {
              past: nextPast,
              future: [],
            },
          },
        };
      });
    },
    [],
  );

  const [mode, setMode] = useState<WorkspaceMode>('flow');
  const [flowView, setFlowView] = useState<FlowViewMode>('canvas');
  const [utilView, setUtilView] = useState<UtilizationViewMode>('graph');
  const [showMode, setShowMode] = useState<NodeShowMode>('IO_HANDLES');
  const [shellFlowchartMode, setShellFlowchartMode] = useState(true);
  const [heatmapEnabled, setHeatmapEnabled] = useState(false);
  const [connectorMode, setConnectorMode] = useState(false);
  const [connectorModalOpen, setConnectorModalOpen] = useState(false);
  const [connectorDraft, setConnectorDraft] = useState<ConnectorDraft | null>(null);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [selectedProcessId, setSelectedProcessId] = useState<string | null>(
    () => activeProject.system.processes[0]?.id ?? null,
  );
  const [processSearch, setProcessSearch] = useState('');
  const [utilCategory, setUtilCategory] = useState<UtilCategoryFilter>('all');
  const [utilSearch, setUtilSearch] = useState('');
  const [utilSort, setUtilSort] = useState<UtilSortMode>('most_used');
  const [utilSelectedIds, setUtilSelectedIds] = useState<string[]>([]);
  const [utilShowAllCategory, setUtilShowAllCategory] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [firebaseModalOpen, setFirebaseModalOpen] = useState(false);
  const [firebaseConfigState, setFirebaseConfigState] = useState<LoadedFirebaseConfig | null>(() =>
    loadFirebaseConfig(),
  );
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>(() =>
    loadFirebaseConfig() ? 'connecting' : 'local',
  );
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const [systemMenuOpen, setSystemMenuOpen] = useState(false);
  const [modal, setModal] = useState<ActiveModal>({ kind: 'none' });
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cloudDbRef = useRef<Firestore | null>(null);
  const cloudReadyRef = useRef(false);
  const isApplyingRemoteRef = useRef(false);
  const cloudPushTimerRef = useRef<number | null>(null);
  const flowViewportByProjectRef = useRef<Record<string, Viewport>>({});
  const flowPositionsByProjectRef = useRef<
    Record<string, Record<string, { x: number; y: number }>>
  >({});

  const getSavedFlowState = useCallback((projectId: string) => {
    return {
      viewport: flowViewportByProjectRef.current[projectId],
      positions: flowPositionsByProjectRef.current[projectId],
    };
  }, []);

  const saveFlowViewport = useCallback((projectId: string, viewport: Viewport) => {
    flowViewportByProjectRef.current[projectId] = viewport;
  }, []);

  const saveFlowPositions = useCallback(
    (projectId: string, positions: Record<string, { x: number; y: number }>) => {
      flowPositionsByProjectRef.current[projectId] = positions;
    },
    [],
  );

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Real-time Firestore cloud subscription when Firebase config is present
  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    if (cloudPushTimerRef.current !== null) {
      window.clearTimeout(cloudPushTimerRef.current);
      cloudPushTimerRef.current = null;
    }

    if (!firebaseConfigState) {
      cloudDbRef.current = null;
      cloudReadyRef.current = false;
      setCloudStatus('local');
      setCloudError(null);
      void teardownFirebase();
      return;
    }

    const { config } = firebaseConfigState;
    setCloudStatus('connecting');
    setCloudError(null);
    cloudReadyRef.current = false;

    void (async () => {
      try {
        const db = await getOrInitFirestore(config);
        if (cancelled) return;
        cloudDbRef.current = db;

        unsubscribe = subscribeToCloudWorkspace(db, config.workspaceId, {
          onInitialEmpty: () => {
            if (cancelled) return;
            setCloudStatus('saving');
            void pushWorkspaceToCloud(db, config.workspaceId, editorStateRef.current.workspace)
              .then(() => {
                if (cancelled) return;
                cloudReadyRef.current = true;
                setCloudStatus('synced');
                setCloudError(null);
                setLastCloudSyncAt(new Date().toISOString());
                notify(`Synced local projects to Firebase ("${config.projectId}")`);
              })
              .catch((err) => {
                if (cancelled) return;
                setCloudStatus('error');
                setCloudError(formatFirestoreError(err));
              });
          },
          onRemoteProjects: (remoteProjects, isInitialSnapshot) => {
            if (cancelled) return;
            isApplyingRemoteRef.current = true;
            setEditorState((prev) => {
              const currentActive = prev.workspace.activeProjectId;
              const nextActiveId = remoteProjects.some((p) => p.id === currentActive)
                ? currentActive
                : remoteProjects[0].id;
              return {
                ...prev,
                workspace: {
                  projects: remoteProjects,
                  activeProjectId: nextActiveId,
                },
              };
            });
            cloudReadyRef.current = true;
            setCloudStatus('synced');
            setCloudError(null);
            setLastCloudSyncAt(new Date().toISOString());
            if (isInitialSnapshot) {
              notify(
                `Loaded ${remoteProjects.length} ${remoteProjects.length === 1 ? 'project' : 'projects'} from Firebase ("${config.projectId}")`,
              );
            }
          },
          onSyncedSnapshot: () => {
            if (cancelled) return;
            cloudReadyRef.current = true;
            setCloudStatus('synced');
            setCloudError(null);
            setLastCloudSyncAt(new Date().toISOString());
          },
          onError: (message) => {
            if (cancelled) return;
            setCloudStatus('error');
            setCloudError(message);
          },
        });
      } catch (err) {
        if (cancelled) return;
        setCloudStatus('error');
        setCloudError(formatFirestoreError(err));
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) {
        unsubscribe();
      }
      if (cloudPushTimerRef.current !== null) {
        window.clearTimeout(cloudPushTimerRef.current);
        cloudPushTimerRef.current = null;
      }
    };
  }, [firebaseConfigState, notify]);

  // Persist locally on every edit and debounce cloud push to Firestore when connected
  useEffect(() => {
    saveProjectsWorkspace(workspace);

    if (isApplyingRemoteRef.current) {
      isApplyingRemoteRef.current = false;
      return;
    }

    if (!firebaseConfigState || !cloudDbRef.current || !cloudReadyRef.current) {
      return;
    }

    if (cloudPushTimerRef.current !== null) {
      window.clearTimeout(cloudPushTimerRef.current);
    }

    const db = cloudDbRef.current;
    const workspaceId = firebaseConfigState.config.workspaceId;

    cloudPushTimerRef.current = window.setTimeout(() => {
      cloudPushTimerRef.current = null;
      setCloudStatus('saving');
      void pushWorkspaceToCloud(db, workspaceId, workspace)
        .then(() => {
          setCloudStatus('synced');
          setCloudError(null);
          setLastCloudSyncAt(new Date().toISOString());
        })
        .catch((err) => {
          setCloudStatus('error');
          setCloudError(formatFirestoreError(err));
        });
    }, 500);
  }, [workspace, firebaseConfigState]);

  const handleConnectFirebase = useCallback(
    (nextConfig: FirebaseWebConfig) => {
      const saved = saveFirebaseConfig(nextConfig);
      setFirebaseConfigState({ config: saved, source: 'runtime' });
      notify(`Connecting to Firebase project "${saved.projectId}"…`);
    },
    [notify],
  );

  const handleDisconnectFirebase = useCallback(() => {
    clearFirebaseConfig();
    setFirebaseConfigState(null);
    setCloudStatus('local');
    setCloudError(null);
    setLastCloudSyncAt(null);
    notify('Disconnected from Firebase (using local browser storage)');
  }, [notify]);

  const handlePushCloudNow = useCallback(() => {
    if (!firebaseConfigState || !cloudDbRef.current) return;
    setCloudStatus('saving');
    void pushWorkspaceToCloud(
      cloudDbRef.current,
      firebaseConfigState.config.workspaceId,
      editorStateRef.current.workspace,
    )
      .then(() => {
        cloudReadyRef.current = true;
        setCloudStatus('synced');
        setCloudError(null);
        setLastCloudSyncAt(new Date().toISOString());
        notify('Pushed local projects to Firebase');
      })
      .catch((err) => {
        setCloudStatus('error');
        setCloudError(formatFirestoreError(err));
      });
  }, [firebaseConfigState, notify]);

  const handlePullCloudNow = useCallback(() => {
    if (!firebaseConfigState || !cloudDbRef.current) return;
    setCloudStatus('connecting');
    void pullWorkspaceFromCloud(cloudDbRef.current, firebaseConfigState.config.workspaceId)
      .then((remote) => {
        if (!remote) {
          setCloudStatus('synced');
          notify('No projects found in cloud workspace yet');
          return;
        }
        isApplyingRemoteRef.current = true;
        setEditorState((prev) => ({
          ...prev,
          workspace: remote,
        }));
        cloudReadyRef.current = true;
        setCloudStatus('synced');
        setCloudError(null);
        setLastCloudSyncAt(new Date().toISOString());
        notify(`Pulled ${remote.projects.length} project(s) from Firebase`);
      })
      .catch((err) => {
        setCloudStatus('error');
        setCloudError(formatFirestoreError(err));
      });
  }, [firebaseConfigState, notify]);

  const handleUndo = useCallback(() => {
    const current = editorStateRef.current;
    const activeId = current.workspace.activeProjectId;
    const stack = current.historyByProject[activeId];
    if (!stack || stack.past.length === 0) return;

    lastCoalesceRef.current = null;
    setEditorState((prev) => {
      const proj = prev.workspace.projects.find((p) => p.id === prev.workspace.activeProjectId);
      if (!proj) return prev;
      const curStack = prev.historyByProject[proj.id];
      if (!curStack || curStack.past.length === 0) return prev;

      const restored = curStack.past[curStack.past.length - 1];
      const nextPast = curStack.past.slice(0, -1);
      const nextFuture = [structuredClone(proj.system), ...curStack.future].slice(0, MAX_HISTORY);
      const now = new Date().toISOString();

      return {
        workspace: {
          ...prev.workspace,
          projects: prev.workspace.projects.map((p) =>
            p.id === proj.id
              ? {
                  ...p,
                  name: restored.systemName || p.name,
                  updatedAt: now,
                  system: restored,
                }
              : p,
          ),
        },
        historyByProject: {
          ...prev.historyByProject,
          [proj.id]: {
            past: nextPast,
            future: nextFuture,
          },
        },
      };
    });

    notify('Undone');
  }, [notify]);

  const handleRedo = useCallback(() => {
    const current = editorStateRef.current;
    const activeId = current.workspace.activeProjectId;
    const stack = current.historyByProject[activeId];
    if (!stack || stack.future.length === 0) return;

    lastCoalesceRef.current = null;
    setEditorState((prev) => {
      const proj = prev.workspace.projects.find((p) => p.id === prev.workspace.activeProjectId);
      if (!proj) return prev;
      const curStack = prev.historyByProject[proj.id];
      if (!curStack || curStack.future.length === 0) return prev;

      const restored = curStack.future[0];
      const nextFuture = curStack.future.slice(1);
      const nextPast = [...curStack.past, structuredClone(proj.system)].slice(-MAX_HISTORY);
      const now = new Date().toISOString();

      return {
        workspace: {
          ...prev.workspace,
          projects: prev.workspace.projects.map((p) =>
            p.id === proj.id
              ? {
                  ...p,
                  name: restored.systemName || p.name,
                  updatedAt: now,
                  system: restored,
                }
              : p,
          ),
        },
        historyByProject: {
          ...prev.historyByProject,
          [proj.id]: {
            past: nextPast,
            future: nextFuture,
          },
        },
      };
    });

    notify('Redone');
  }, [notify]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;

      const key = event.key.toLowerCase();
      if (key === 'k') {
        event.preventDefault();
        setQuickSearchOpen((prev) => !prev);
        return;
      }

      // Allow native Undo/Redo inside text inputs or while a modal overlay is open
      const target = event.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      );
      if (
        isEditable ||
        connectorModalOpen ||
        firebaseModalOpen ||
        modal.kind !== 'none' ||
        quickSearchOpen
      ) {
        return;
      }

      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        handleUndo();
      } else if ((key === 'z' && event.shiftKey) || (key === 'y' && !event.metaKey)) {
        event.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo, connectorModalOpen, firebaseModalOpen, modal.kind, quickSearchOpen]);

  useEffect(() => {
    if (mode === 'utilization' && utilSelectedIds.length === 0 && system.catalog.length > 0) {
      const topNonIo = system.catalog
        .filter((item) => item.category !== 'io')
        .sort((a, b) => getCatalogUsage(system, b.id).total - getCatalogUsage(system, a.id).total);
      if (topNonIo[0]) {
        setUtilSelectedIds([topNonIo[0].id]);
      }
    }
  }, [mode, utilSelectedIds.length, system]);

  const toggleHeatmap = useCallback(() => {
    setHeatmapEnabled((prev) => {
      const next = !prev;
      notify(
        next
          ? 'Heatmap ON — color by relationships, aura size by item count'
          : 'Heatmap OFF',
      );
      return next;
    });
  }, [notify]);

  const selectedProcess = useMemo(
    () => system.processes.find((p) => p.id === selectedProcessId) ?? system.processes[0] ?? null,
    [system.processes, selectedProcessId],
  );

  const handleUpdateField = useCallback(
    <K extends keyof ProcessStep>(processId: string, field: K, value: ProcessStep[K]) => {
      const isTextField =
        field === 'code' || field === 'name' || field === 'owner' || field === 'description';
      setSystem(
        (prev) => ({
          ...prev,
          processes: prev.processes.map((proc) =>
            proc.id === processId ? { ...proc, [field]: value } : proc,
          ),
        }),
        isTextField ? { coalesceKey: `field:${processId}:${String(field)}` } : undefined,
      );
    },
    [setSystem],
  );

  const handleUpdateActivity = useCallback(
    (processId: string, stepIndex: number, text: string) => {
      setSystem(
        (prev) => {
          const proc = prev.processes.find((p) => p.id === processId);
          if (!proc || stepIndex < 0 || stepIndex >= proc.activities.length) return prev;
          if (proc.activities[stepIndex] === text) return prev;
          const nextActivities = proc.activities.map((act, idx) =>
            idx === stepIndex ? text : act,
          );
          return {
            ...prev,
            processes: prev.processes.map((p) =>
              p.id === processId ? { ...p, activities: nextActivities } : p,
            ),
          };
        },
        { coalesceKey: `activity:${processId}:${stepIndex}` },
      );
    },
    [setSystem],
  );

  const handleAddActivity = useCallback(
    (processId: string, text: string, afterIndex?: number) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setSystem((prev) => {
        const proc = prev.processes.find((p) => p.id === processId);
        if (!proc) return prev;
        const nextActivities = [...proc.activities];
        let insertIndex = nextActivities.length;
        if (
          typeof afterIndex === 'number' &&
          afterIndex >= 0 &&
          afterIndex < nextActivities.length
        ) {
          insertIndex = afterIndex + 1;
          nextActivities.splice(insertIndex, 0, trimmed);
        } else {
          nextActivities.push(trimmed);
        }
        notify(`Added step to ${proc.code}`);
        return {
          ...prev,
          processes: prev.processes.map((p) =>
            p.id === processId ? { ...p, activities: nextActivities } : p,
          ),
          granularLayout: remapGranularLayoutOnInsert(prev.granularLayout, processId, insertIndex),
        };
      });
    },
    [notify, setSystem],
  );

  const handleDeleteActivity = useCallback(
    (processId: string, stepIndex: number) => {
      setSystem((prev) => {
        const proc = prev.processes.find((p) => p.id === processId);
        if (!proc || stepIndex < 0 || stepIndex >= proc.activities.length) return prev;
        const nextActivities = proc.activities.filter((_, idx) => idx !== stepIndex);
        notify(`Removed step from ${proc.code}`);
        return {
          ...prev,
          processes: prev.processes.map((p) =>
            p.id === processId ? { ...p, activities: nextActivities } : p,
          ),
          granularLayout: remapGranularLayoutOnDelete(prev.granularLayout, processId, stepIndex),
        };
      });
    },
    [notify, setSystem],
  );

  const handleMoveActivity = useCallback(
    (processId: string, stepIndex: number, direction: -1 | 1) => {
      setSystem((prev) => {
        const proc = prev.processes.find((p) => p.id === processId);
        if (!proc) return prev;
        const targetIndex = stepIndex + direction;
        if (
          stepIndex < 0 ||
          stepIndex >= proc.activities.length ||
          targetIndex < 0 ||
          targetIndex >= proc.activities.length
        ) {
          return prev;
        }
        const nextActivities = [...proc.activities];
        const [moved] = nextActivities.splice(stepIndex, 1);
        nextActivities.splice(targetIndex, 0, moved);
        return {
          ...prev,
          processes: prev.processes.map((p) =>
            p.id === processId ? { ...p, activities: nextActivities } : p,
          ),
          granularLayout: remapGranularLayoutOnMove(
            prev.granularLayout,
            processId,
            stepIndex,
            targetIndex,
          ),
        };
      });
    },
    [setSystem],
  );

  const handleTransferActivityToProcess = useCallback(
    (fromProcessId: string, stepIndex: number, toProcessId: string) => {
      if (fromProcessId === toProcessId) return;
      setSystem((prev) => {
        const fromProc = prev.processes.find((p) => p.id === fromProcessId);
        const toProc = prev.processes.find((p) => p.id === toProcessId);
        if (!fromProc || !toProc) return prev;
        if (stepIndex < 0 || stepIndex >= fromProc.activities.length) return prev;

        const stepText = fromProc.activities[stepIndex];
        const nextFromActivities = fromProc.activities.filter((_, idx) => idx !== stepIndex);
        const newTargetIndex = toProc.activities.length;
        const nextToActivities = [...toProc.activities, stepText];

        notify(`Moved step from ${fromProc.code} to ${toProc.code}`);
        return {
          ...prev,
          processes: prev.processes.map((p) => {
            if (p.id === fromProcessId) return { ...p, activities: nextFromActivities };
            if (p.id === toProcessId) return { ...p, activities: nextToActivities };
            return p;
          }),
          granularLayout: remapGranularLayoutOnTransfer(
            prev.granularLayout,
            fromProcessId,
            stepIndex,
            toProcessId,
            newTargetIndex,
          ),
        };
      });
    },
    [notify, setSystem],
  );

  const handleUpdateGranularLayout = useCallback(
    (
      updater: (prev: GranularLayoutState) => GranularLayoutState,
      options?: { coalesceKey?: string; notice?: string },
    ) => {
      setSystem(
        (prev) => ({
          ...prev,
          granularLayout: updater(prev.granularLayout ?? {}),
        }),
        options?.coalesceKey ? { coalesceKey: options.coalesceKey } : undefined,
      );
      if (options?.notice) {
        notify(options.notice);
      }
    },
    [notify, setSystem],
  );

  const handleAddOrLinkItem = useCallback(
    (processId: string, field: TurtleLegField, name: string, existingItemId?: string) => {
      const category = fieldToCategory(field);

      setSystem((prev) => {
        const proc = prev.processes.find((p) => p.id === processId);
        if (!proc) return prev;

        let catalogItem = existingItemId
          ? prev.catalog.find((item) => item.id === existingItemId)
          : undefined;
        let nextCatalog = prev.catalog;

        if (!catalogItem) {
          const trimmed = name.trim();
          if (!trimmed) return prev;

          catalogItem = prev.catalog.find(
            (item) =>
              item.category === category && item.name.toLowerCase() === trimmed.toLowerCase(),
          );
          if (!catalogItem) {
            catalogItem = {
              id: createId(category),
              category,
              name: trimmed,
              detail: '',
            };
            nextCatalog = [...prev.catalog, catalogItem];
          }
        }

        if (proc[field].includes(catalogItem.id)) return prev;

        const nextSystem: ProcessSystem = {
          ...prev,
          catalog: nextCatalog,
          processes: prev.processes.map((p) =>
            p.id === processId ? { ...p, [field]: [...p[field], catalogItem.id] } : p,
          ),
        };

        if (category === 'io') {
          const { producersByItem, consumersByItem } = analyzeSystem(nextSystem);
          if (field === 'inputs') {
            const upstream = (producersByItem.get(catalogItem.id) ?? []).filter(
              (p) => p.id !== processId,
            );
            notify(
              upstream.length > 0
                ? `Auto-linked from ${upstream.map((p) => p.code).join(', ')} via "${catalogItem.name}"`
                : `Added "${catalogItem.name}" to growing I/O menu`,
            );
          } else {
            const downstream = (consumersByItem.get(catalogItem.id) ?? []).filter(
              (p) => p.id !== processId,
            );
            notify(
              downstream.length > 0
                ? `Auto-linked to ${downstream.map((p) => p.code).join(', ')} via "${catalogItem.name}"`
                : `Added "${catalogItem.name}" to growing I/O menu`,
            );
          }
        } else {
          const count = getCatalogUsage(nextSystem, catalogItem.id).total;
          notify(
            count > 1
              ? `Linked "${catalogItem.name}" (used in ${count} processes)`
              : `Added "${catalogItem.name}"`,
          );
        }

        return nextSystem;
      });
    },
    [notify],
  );

  const handleRemoveItem = useCallback(
    (processId: string, field: TurtleLegField, itemId: string) => {
      setSystem((prev) => ({
        ...prev,
        processes: prev.processes.map((proc) =>
          proc.id === processId
            ? { ...proc, [field]: proc[field].filter((id) => id !== itemId) }
            : proc,
        ),
        manualLinks: (prev.manualLinks ?? []).filter((link) => {
          if (field === 'outputs' && link.sourceProcessId === processId && link.sourceOutputId === itemId) {
            return false;
          }
          if (field === 'inputs' && link.targetProcessId === processId && link.targetInputId === itemId) {
            return false;
          }
          return true;
        }),
      }));
    },
    [],
  );

  const toggleConnectorMode = useCallback(() => {
    setMode('flow');
    setFlowView('canvas');
    setConnectorMode((prev) => {
      const next = !prev;
      notify(
        next
          ? 'Connector Tool ON — click an Output then a target Input (or drag handles)'
          : 'Connector Tool OFF',
      );
      return next;
    });
  }, [notify]);

  const handleOpenConnectorModal = useCallback((draft: ConnectorDraft) => {
    setConnectorDraft(draft);
    setConnectorModalOpen(true);
  }, []);

  const handleWeaveConnection = useCallback(
    (params: WeaveConnectionParams) => {
      if (params.sourceProcessId === params.targetProcessId) {
        notify('Cannot connect a process to itself');
        return;
      }

      setSystem((prev) => {
        const srcProc = prev.processes.find((p) => p.id === params.sourceProcessId);
        const dstProc = prev.processes.find((p) => p.id === params.targetProcessId);
        if (!srcProc || !dstProc) return prev;

        let nextCatalog = prev.catalog;

        const resolveOrCreateIo = (existingId?: string, newName?: string) => {
          if (existingId) {
            const found = nextCatalog.find((c) => c.id === existingId);
            if (found) return found;
          }
          const trimmed = newName?.trim();
          if (!trimmed) return undefined;
          const byName = nextCatalog.find(
            (c) => c.category === 'io' && c.name.toLowerCase() === trimmed.toLowerCase(),
          );
          if (byName) return byName;
          const created = {
            id: createId('io'),
            category: 'io' as const,
            name: trimmed,
            detail: '',
          };
          nextCatalog = [...nextCatalog, created];
          return created;
        };

        const outItem = resolveOrCreateIo(params.sourceOutputId, params.newSourceOutputName);
        if (!outItem) return prev;

        const inItem = params.linkSameItem
          ? outItem
          : resolveOrCreateIo(params.targetInputId, params.newTargetInputName);
        if (!inItem) return prev;

        const nextProcesses = prev.processes.map((proc) => {
          if (proc.id === srcProc.id && !proc.outputs.includes(outItem.id)) {
            return { ...proc, outputs: [...proc.outputs, outItem.id] };
          }
          if (proc.id === dstProc.id && !proc.inputs.includes(inItem.id)) {
            return { ...proc, inputs: [...proc.inputs, inItem.id] };
          }
          return proc;
        });

        let nextManualLinks = prev.manualLinks ?? [];
        if (outItem.id !== inItem.id) {
          const alreadyExists = nextManualLinks.some(
            (l) =>
              l.sourceProcessId === srcProc.id &&
              l.sourceOutputId === outItem.id &&
              l.targetProcessId === dstProc.id &&
              l.targetInputId === inItem.id,
          );
          if (!alreadyExists) {
            const nextLink: ManualLink = {
              id: createId('ml'),
              sourceProcessId: srcProc.id,
              sourceOutputId: outItem.id,
              targetProcessId: dstProc.id,
              targetInputId: inItem.id,
              label: params.label,
            };
            nextManualLinks = [...nextManualLinks, nextLink];
          }
          notify(`Wove ${srcProc.code} "${outItem.name}" → ${dstProc.code} "${inItem.name}"`);
        } else {
          notify(`Wove "${outItem.name}" (${srcProc.code} → ${dstProc.code} auto-linked)`);
        }

        return {
          ...prev,
          catalog: nextCatalog,
          processes: nextProcesses,
          manualLinks: nextManualLinks,
        };
      });
    },
    [notify],
  );

  const handleDeleteManualLink = useCallback(
    (manualLinkId: string) => {
      setSystem((prev) => ({
        ...prev,
        manualLinks: (prev.manualLinks ?? []).filter((link) => link.id !== manualLinkId),
      }));
      notify('Removed manual relationship');
    },
    [notify, setSystem],
  );

  const handleRequestDeleteAutoLink = useCallback((draft: AutoLinkDeleteDraft) => {
    setModal({ kind: 'confirm_delete_autolink', draft });
  }, []);

  const handleConfirmDeleteAutoLink = useCallback(
    (draft: AutoLinkDeleteDraft, side: 'target_input' | 'source_output' | 'both') => {
      setSystem((prev) => {
        const srcProc = prev.processes.find((p) => p.id === draft.sourceProcessId);
        const dstProc = prev.processes.find((p) => p.id === draft.targetProcessId);

        const nextProcesses = prev.processes.map((proc) => {
          if (side === 'target_input' && proc.id === draft.targetProcessId) {
            return { ...proc, inputs: proc.inputs.filter((id) => id !== draft.itemId) };
          }
          if (side === 'source_output' && proc.id === draft.sourceProcessId) {
            return { ...proc, outputs: proc.outputs.filter((id) => id !== draft.itemId) };
          }
          if (side === 'both') {
            if (proc.id === draft.targetProcessId) {
              return { ...proc, inputs: proc.inputs.filter((id) => id !== draft.itemId) };
            }
            if (proc.id === draft.sourceProcessId) {
              return { ...proc, outputs: proc.outputs.filter((id) => id !== draft.itemId) };
            }
          }
          return proc;
        });

        const nextManualLinks = (prev.manualLinks ?? []).filter((link) => {
          if (
            (side === 'target_input' || side === 'both') &&
            link.targetProcessId === draft.targetProcessId &&
            link.targetInputId === draft.itemId
          ) {
            return false;
          }
          if (
            (side === 'source_output' || side === 'both') &&
            link.sourceProcessId === draft.sourceProcessId &&
            link.sourceOutputId === draft.itemId
          ) {
            return false;
          }
          return true;
        });

        if (side === 'target_input') {
          notify(`Removed "${draft.itemName}" input from ${dstProc?.code ?? 'target'}`);
        } else if (side === 'source_output') {
          notify(`Removed "${draft.itemName}" output from ${srcProc?.code ?? 'source'}`);
        } else {
          notify(`Removed "${draft.itemName}" auto-link`);
        }

        return {
          ...prev,
          processes: nextProcesses,
          manualLinks: nextManualLinks,
        };
      });
    },
    [notify, setSystem],
  );

  const toggleShellFlowchartMode = useCallback(() => {
    setShellFlowchartMode((prev) => {
      const next = !prev;
      notify(
        next
          ? 'Flowchart mode ON — showing main flows between stages'
          : 'Flowchart mode OFF — showing individual I/O connections',
      );
      return next;
    });
  }, [notify]);

  const handleToggleMatrixAssignment = useCallback(
    (processId: string, itemId: string) => {
      setSystem((prev) => {
        const proc = prev.processes.find((p) => p.id === processId);
        const item = prev.catalog.find((c) => c.id === itemId);
        if (!proc || !item) return prev;

        return {
          ...prev,
          processes: prev.processes.map((p) => {
            if (p.id !== processId) return p;

            if (item.category === 'io') {
              const isIn = p.inputs.includes(itemId);
              const isOut = p.outputs.includes(itemId);
              if (!isIn && !isOut) {
                notify(`Set "${item.name}" as Input on ${p.code}`);
                return { ...p, inputs: [...p.inputs, itemId] };
              }
              if (isIn && !isOut) {
                notify(`Switched "${item.name}" to Output on ${p.code}`);
                return {
                  ...p,
                  inputs: p.inputs.filter((id) => id !== itemId),
                  outputs: [...p.outputs, itemId],
                };
              }
              if (!isIn && isOut) {
                notify(`Set "${item.name}" as both Input & Output on ${p.code}`);
                return { ...p, inputs: [...p.inputs, itemId] };
              }
              notify(`Removed "${item.name}" from ${p.code}`);
              return {
                ...p,
                inputs: p.inputs.filter((id) => id !== itemId),
                outputs: p.outputs.filter((id) => id !== itemId),
              };
            }

            const field = nonIoCategoryToField(item.category);
            const assigned = p[field].includes(itemId);
            notify(
              assigned
                ? `Unassigned "${item.name}" from ${p.code}`
                : `Assigned "${item.name}" to ${p.code}`,
            );
            return {
              ...p,
              [field]: assigned
                ? p[field].filter((id) => id !== itemId)
                : [...p[field], itemId],
            };
          }),
        };
      });
    },
    [notify],
  );

  const handleConnectUtilization = useCallback(
    (itemId: string, processId: string) => {
      setSystem((prev) => {
        const item = prev.catalog.find((c) => c.id === itemId);
        const proc = prev.processes.find((p) => p.id === processId);
        if (!item || !proc) return prev;

        const field: TurtleLegField =
          item.category === 'io' ? 'inputs' : nonIoCategoryToField(item.category);

        if (proc[field].includes(itemId)) return prev;

        notify(`Connected "${item.name}" → ${proc.code}`);
        return {
          ...prev,
          processes: prev.processes.map((p) =>
            p.id === processId ? { ...p, [field]: [...p[field], itemId] } : p,
          ),
        };
      });
    },
    [notify],
  );

  const handleCreateProcess = useCallback(
    (draft: NewProcessDraft) => {
      const nextProcess: ProcessStep = {
        id: createId('p'),
        code: draft.code,
        name: draft.name,
        systemType: draft.systemType,
        owner: draft.owner,
        description: draft.description,
        activities: [
          'Verify incoming inputs and specifications',
          'Execute core process transformation',
          'Inspect and release outputs',
        ],
        inputs: draft.prelinkOutputId ? [draft.prelinkOutputId] : [],
        outputs: [],
        resources: [],
        people: [],
        methods: [],
        criteria: [],
      };

      setSystem((prev) => ({
        ...prev,
        processes: [...prev.processes, nextProcess],
      }));
      setSelectedProcessId(nextProcess.id);
      setMode('flow');
      setInspectorOpen(true);
      notify(`Created ${nextProcess.code} — ${nextProcess.name}`);
    },
    [notify],
  );

  const handleDuplicateProcess = useCallback(
    (processId: string) => {
      const source = system.processes.find((p) => p.id === processId);
      if (!source) return;

      const copy: ProcessStep = {
        ...structuredClone(source),
        id: createId('p'),
        code: `P-${String(system.processes.length + 1).padStart(2, '0')}`,
        name: `${source.name} (Copy)`,
      };

      setSystem((prev) => ({
        ...prev,
        processes: [...prev.processes, copy],
      }));
      setSelectedProcessId(copy.id);
      notify(`Duplicated as ${copy.code}`);
    },
    [system.processes, notify],
  );

  const handleDeleteProcess = useCallback(
    (processId: string) => {
      const target = system.processes.find((p) => p.id === processId);
      if (!target) return;

      setSystem((prev) => ({
        ...prev,
        processes: prev.processes.filter((p) => p.id !== processId),
        manualLinks: (prev.manualLinks ?? []).filter(
          (link) => link.sourceProcessId !== processId && link.targetProcessId !== processId,
        ),
        granularLayout: cleanupGranularLayoutOnDeleteProcess(prev.granularLayout, processId),
      }));
      if (selectedProcessId === processId) {
        setSelectedProcessId(system.processes.find((p) => p.id !== processId)?.id ?? null);
      }
      notify(`Deleted ${target.code}`);
    },
    [system.processes, selectedProcessId, setSystem, notify],
  );

  const handleRequestDeleteProcess = useCallback((processId: string) => {
    setModal({ kind: 'confirm_delete_process', processId });
  }, []);

  const handleJumpUtilization = useCallback(
    (itemId: string) => {
      const item = system.catalog.find((c) => c.id === itemId);
      if (!item) return;

      setMode('utilization');
      setUtilView('graph');
      setUtilCategory(item.category);
      setUtilShowAllCategory(false);
      setUtilSelectedIds([itemId]);
    },
    [system.catalog],
  );

  const handleSelectUtilItem = useCallback((itemId: string, multiSelect: boolean) => {
    setUtilShowAllCategory(false);
    setUtilSelectedIds((prev) =>
      multiSelect
        ? prev.includes(itemId)
          ? prev.filter((id) => id !== itemId)
          : [...prev, itemId]
        : [itemId],
    );
  }, []);

  const handleSelectProject = useCallback(
    (projectId: string) => {
      const target = workspace.projects.find((p) => p.id === projectId);
      if (!target || target.id === workspace.activeProjectId) return;
      setWorkspace((prev) => ({ ...prev, activeProjectId: projectId }));
      setSelectedProcessId(target.system.processes[0]?.id ?? null);
      setUtilSelectedIds([]);
      setProcessSearch('');
      setConnectorMode(false);
      notify(`Switched to "${target.name}"`);
    },
    [workspace.projects, workspace.activeProjectId, notify],
  );

  const handleCreateProject = useCallback(
    (params: { name: string; description?: string; templateKey: TemplateKey }) => {
      const created = createProjectFromTemplate(params.templateKey, params.name, params.description);
      setWorkspace((prev) => ({
        projects: [created, ...prev.projects],
        activeProjectId: created.id,
      }));
      setSelectedProcessId(created.system.processes[0]?.id ?? null);
      setUtilSelectedIds([]);
      setMode('flow');
      setFlowView('canvas');
      setConnectorMode(false);
      notify(`Created project "${created.name}"`);
    },
    [notify],
  );

  const handleDuplicateProject = useCallback(
    (projectId: string) => {
      const source = workspace.projects.find((p) => p.id === projectId);
      if (!source) return;
      const copy = createProjectRecord(structuredClone(source.system), {
        name: `${source.name} (Copy)`,
        description: source.description,
      });
      setWorkspace((prev) => ({
        projects: [copy, ...prev.projects],
        activeProjectId: copy.id,
      }));
      setSelectedProcessId(copy.system.processes[0]?.id ?? null);
      setUtilSelectedIds([]);
      notify(`Duplicated project as "${copy.name}"`);
    },
    [workspace.projects, notify],
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      if (workspace.projects.length <= 1) {
        notify('At least one project must remain');
        return;
      }
      const target = workspace.projects.find((p) => p.id === projectId);
      if (!target) return;
      const remaining = workspace.projects.filter((p) => p.id !== projectId);
      const nextActive =
        workspace.activeProjectId === projectId ? remaining[0] : activeProject;

      setWorkspace({
        projects: remaining,
        activeProjectId: nextActive.id,
      });
      if (workspace.activeProjectId === projectId) {
        setSelectedProcessId(nextActive.system.processes[0]?.id ?? null);
        setUtilSelectedIds([]);
      }
      notify(`Deleted project "${target.name}"`);
    },
    [workspace.projects, workspace.activeProjectId, activeProject, notify],
  );

  const handleCreateFromTemplateQuick = (template: TemplateKey) => {
    setSystemMenuOpen(false);
    const created = createProjectFromTemplate(template);
    setWorkspace((prev) => ({
      projects: [created, ...prev.projects],
      activeProjectId: created.id,
    }));
    setSelectedProcessId(created.system.processes[0]?.id ?? null);
    setUtilSelectedIds([]);
    notify(`Created new project "${created.name}"`);
  };

  const handleExportJson = () => {
    setSystemMenuOpen(false);
    const blob = new Blob([JSON.stringify(system, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${system.systemName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_arachnoshell.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Exported project JSON');
  };

  const handleImportJson = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<ProcessSystem>;
        if (!Array.isArray(parsed.processes) || !Array.isArray(parsed.catalog)) {
          throw new Error('Invalid');
        }
        const importedProject = createProjectRecord({
          systemName: parsed.systemName || file.name.replace(/\.json$/i, '') || 'Imported Project',
          catalog: parsed.catalog,
          processes: parsed.processes,
          manualLinks: Array.isArray(parsed.manualLinks) ? parsed.manualLinks : [],
          granularLayout: parsed.granularLayout,
        });
        setWorkspace((prev) => ({
          projects: [importedProject, ...prev.projects],
          activeProjectId: importedProject.id,
        }));
        setSelectedProcessId(importedProject.system.processes[0]?.id ?? null);
        setUtilSelectedIds([]);
        notify(`Imported project "${importedProject.name}"`);
      } catch {
        notify('Invalid ArachnoShell JSON file');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const topUtilizationStats = useMemo(() => {
    const topFor = (category: CatalogCategory) =>
      system.catalog
        .filter((item) => item.category === category)
        .map((item) => ({ name: item.name, count: getCatalogUsage(system, item.id).total }))
        .sort((a, b) => b.count - a.count)[0] ?? { name: '—', count: 0 };

    return {
      people: topFor('people'),
      resource: topFor('resource'),
      method: topFor('method'),
      criteria: topFor('criteria'),
    };
  }, [system]);

  return (
    <div className="tf-app" onClick={() => systemMenuOpen && setSystemMenuOpen(false)}>
      <header className="tf-appbar">
        <div className="tf-brand">
          <button
            type="button"
            className="tf-icon-btn"
            title="Toggle left sidebar"
            onClick={() => setLeftSidebarOpen((prev) => !prev)}
          >
            <PanelLeft size={16} />
          </button>

          <div className="tf-brand-mark" aria-hidden="true">
            <Hexagon size={17} />
          </div>

          <h1 className="tf-brand-title">ArachnoShell</h1>

          <ProjectSwitcher
            projects={workspace.projects}
            activeProjectId={activeProject.id}
            onSelectProject={handleSelectProject}
            onOpenNewProject={() => setModal({ kind: 'new_project' })}
            onDuplicateProject={handleDuplicateProject}
            onRenameActiveProject={() => setModal({ kind: 'rename_system' })}
            onDeleteProject={handleDeleteProject}
            onImportAsNewProject={() => fileInputRef.current?.click()}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="tf-segmented" role="tablist" aria-label="Workspace mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'flow'}
              className={`tf-seg-btn ${mode === 'flow' ? 'active' : ''}`}
              onClick={() => setMode('flow')}
            >
              <Workflow size={14} />
              <span>Process Flow</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'utilization'}
              className={`tf-seg-btn ${mode === 'utilization' ? 'active' : ''}`}
              onClick={() => setMode('utilization')}
            >
              <Network size={14} />
              <span>Utilization Mode</span>
            </button>
          </div>

          {mode === 'flow' ? (
            <div className="tf-segmented">
              <button
                type="button"
                className={`tf-seg-btn ${flowView === 'canvas' ? 'active-soft' : ''}`}
                onClick={() => setFlowView('canvas')}
              >
                <LayoutGrid size={13} />
                <span>Flow Canvas</span>
              </button>
              <button
                type="button"
                className={`tf-seg-btn ${flowView === 'turtle' ? 'active-soft' : ''}`}
                onClick={() => setFlowView('turtle')}
              >
                <Hexagon size={13} />
                <span>Turtle Diagram</span>
              </button>
              <button
                type="button"
                className={`tf-seg-btn ${flowView === 'flowchart' ? 'active-soft' : ''}`}
                onClick={() => setFlowView('flowchart')}
              >
                <GitBranch size={13} />
                <span>Granular Flowchart</span>
              </button>
            </div>
          ) : (
            <div className="tf-segmented">
              <button
                type="button"
                className={`tf-seg-btn ${utilView === 'graph' ? 'active-soft' : ''}`}
                onClick={() => setUtilView('graph')}
              >
                <Network size={13} />
                <span>Connection Graph</span>
              </button>
              <button
                type="button"
                className={`tf-seg-btn ${utilView === 'matrix' ? 'active-soft' : ''}`}
                onClick={() => setUtilView('matrix')}
              >
                <Table2 size={13} />
                <span>Usage Matrix</span>
              </button>
            </div>
          )}
        </div>

        <div className="tf-actions">
          <div className="tf-history-group" role="group" aria-label="History controls">
            <button
              type="button"
              className="tf-btn tf-history-btn"
              disabled={!canUndo}
              aria-label="Undo"
              title={
                canUndo
                  ? `Undo (Ctrl/Cmd+Z) · ${activeHistory.past.length} ${activeHistory.past.length === 1 ? 'step' : 'steps'}`
                  : 'Undo (Ctrl/Cmd+Z)'
              }
              onClick={handleUndo}
            >
              <Undo2 size={13} />
              <span>Undo</span>
            </button>
            <button
              type="button"
              className="tf-btn tf-history-btn"
              disabled={!canRedo}
              aria-label="Redo"
              title={
                canRedo
                  ? `Redo (Ctrl/Cmd+Shift+Z) · ${activeHistory.future.length} ${activeHistory.future.length === 1 ? 'step' : 'steps'}`
                  : 'Redo (Ctrl/Cmd+Shift+Z)'
              }
              onClick={handleRedo}
            >
              <Redo2 size={13} />
              <span>Redo</span>
            </button>
          </div>

          <button
            type="button"
            className={`tf-btn ${connectorMode ? 'tf-btn-connect-active' : ''}`}
            aria-pressed={connectorMode}
            title="Connector Tool: manually link an Output to an Input (even with different names)"
            onClick={() => {
              if (mode === 'flow' && (flowView === 'turtle' || flowView === 'flowchart')) {
                handleOpenConnectorModal({
                  sourceProcessId: selectedProcess?.id,
                  sourceOutputId: selectedProcess?.outputs[0],
                });
              } else {
                toggleConnectorMode();
              }
            }}
          >
            <Cable size={13} />
            <span>Connect</span>
          </button>

          <button
            type="button"
            className={`tf-btn ${heatmapEnabled ? 'tf-btn-heatmap-active' : ''}`}
            aria-pressed={heatmapEnabled}
            title="Toggle Heatmap aura (color = relationships, aura size = item count)"
            onClick={toggleHeatmap}
          >
            <Flame size={13} />
            <span>Heatmap</span>
          </button>

          <button
            type="button"
            className="tf-btn"
            title="Quick search (Cmd/Ctrl + K)"
            onClick={() => setQuickSearchOpen(true)}
          >
            <Search size={13} />
            <span className="tf-kbd">⌘K</span>
          </button>

          <button
            type="button"
            className={`tf-btn tf-btn-cloud-${cloudStatus}`}
            title={
              cloudStatus === 'synced'
                ? `Firebase Cloud Synced (${firebaseConfigState?.config.projectId} / ${firebaseConfigState?.config.workspaceId})`
                : cloudStatus === 'connecting' || cloudStatus === 'saving'
                  ? 'Syncing with Firebase Firestore…'
                  : cloudStatus === 'error'
                    ? `Firebase Sync Error: ${cloudError ?? 'Click to configure'}`
                    : 'Local Storage Only — Click to connect Firebase Firestore Cloud Sync'
            }
            onClick={() => setFirebaseModalOpen(true)}
          >
            {cloudStatus === 'synced' ? (
              <Cloud size={13} style={{ color: '#22c55e' }} />
            ) : cloudStatus === 'connecting' || cloudStatus === 'saving' ? (
              <Loader2 size={13} className="tf-spin" style={{ color: '#38bdf8' }} />
            ) : cloudStatus === 'error' ? (
              <AlertTriangle size={13} style={{ color: '#f59e0b' }} />
            ) : (
              <CloudOff size={13} />
            )}
            <span>
              {cloudStatus === 'synced'
                ? 'Cloud'
                : cloudStatus === 'connecting' || cloudStatus === 'saving'
                  ? 'Syncing…'
                  : cloudStatus === 'error'
                    ? 'Cloud Error'
                    : 'Firebase'}
            </span>
          </button>

          <button
            type="button"
            className="tf-btn"
            onClick={() => setModal({ kind: 'registry', category: 'io' })}
          >
            <BookOpen size={13} />
            <span>Registry ({system.catalog.length})</span>
          </button>

          <button
            type="button"
            className="tf-btn tf-btn-primary"
            onClick={() => setModal({ kind: 'new_process' })}
          >
            <Plus size={14} />
            <span>New Process</span>
          </button>

          <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="tf-btn"
              style={{ padding: '6px 8px' }}
              aria-label="System menu"
              onClick={() => setSystemMenuOpen((prev) => !prev)}
            >
              <EllipsisVertical size={14} />
            </button>

            {systemMenuOpen && (
              <div
                className="tf-combo-menu"
                style={{ left: 'auto', right: 0, width: 268, maxHeight: 380 }}
              >
                <div
                  style={{
                    padding: '6px 8px',
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--muted-foreground, #8b949e)',
                    borderBottom: '1px solid var(--card-border, #222a38)',
                  }}
                >
                  New Project from Template
                </div>

                {TEMPLATE_CATALOG.map((tpl) => (
                  <button
                    key={tpl.key}
                    type="button"
                    className="tf-combo-item"
                    onClick={() => handleCreateFromTemplateQuick(tpl.key)}
                  >
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {tpl.title}
                    </span>
                    <span style={{ color: 'var(--muted-foreground, #8b949e)', flexShrink: 0 }}>
                      {tpl.stepsLabel}
                    </span>
                  </button>
                ))}

                <div
                  style={{ margin: '4px 0', borderTop: '1px solid var(--card-border, #222a38)' }}
                />

                <button type="button" className="tf-combo-item" onClick={handleExportJson}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <Download size={13} /> Export Project JSON
                  </span>
                </button>
                <button
                  type="button"
                  className="tf-combo-item"
                  onClick={() => {
                    setSystemMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <Upload size={13} /> Import JSON as New Project
                  </span>
                </button>
                <button
                  type="button"
                  className="tf-combo-item"
                  onClick={() => {
                    setSystemMenuOpen(false);
                    setModal({ kind: 'audit' });
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <FileText size={13} /> Audit Report (Markdown)
                  </span>
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={handleImportJson}
            />
          </div>
        </div>
      </header>

      <div className="tf-body">
        <LeftSidebar
          open={leftSidebarOpen}
          mode={mode}
          system={system}
          heatmapEnabled={heatmapEnabled}
          selectedProcessId={selectedProcess?.id ?? null}
          processSearch={processSearch}
          onProcessSearchChange={setProcessSearch}
          onSelectProcess={(processId) => {
            setSelectedProcessId(processId);
            setInspectorOpen(true);
          }}
          onToggleProcessHidden={(processId) =>
            setSystem((prev) => ({
              ...prev,
              processes: prev.processes.map((proc) =>
                proc.id === processId ? { ...proc, hidden: !proc.hidden } : proc,
              ),
            }))
          }
          onDeleteProcess={handleRequestDeleteProcess}
          onRenameSystem={() => setModal({ kind: 'rename_system' })}
          utilCategory={utilCategory}
          onUtilCategoryChange={setUtilCategory}
          utilSearch={utilSearch}
          onUtilSearchChange={setUtilSearch}
          utilSort={utilSort}
          onUtilSortChange={setUtilSort}
          utilSelectedIds={utilSelectedIds}
          onSelectUtilItem={handleSelectUtilItem}
          onClearUtilSelection={() => setUtilSelectedIds([])}
          utilShowAllCategory={utilShowAllCategory}
          onToggleUtilShowAllCategory={() => setUtilShowAllCategory((prev) => !prev)}
        />

        <main className="tf-main">
          {mode === 'utilization' && (
            <div className="tf-util-banner">
              {[
                {
                  label: 'Most Utilized Person',
                  stat: topUtilizationStats.people,
                  color: CATEGORY_META.people.colorExpr,
                },
                {
                  label: 'Most Shared Resource',
                  stat: topUtilizationStats.resource,
                  color: CATEGORY_META.resource.colorExpr,
                },
                {
                  label: 'Most Referenced Method',
                  stat: topUtilizationStats.method,
                  color: CATEGORY_META.method.colorExpr,
                },
                {
                  label: 'Broadest KPI / Measure',
                  stat: topUtilizationStats.criteria,
                  color: CATEGORY_META.criteria.colorExpr,
                },
              ].map((card) => (
                <div key={card.label} className="tf-stat-card">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12,
                      color: 'var(--muted-foreground, #8b949e)',
                    }}
                  >
                    <span
                      style={{ width: 7, height: 7, borderRadius: 99, background: card.color }}
                    />
                    <span>{card.label}</span>
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {card.stat.name}
                  </div>
                  <div
                    style={{
                      fontFamily: 'ui-monospace, monospace',
                      fontSize: 12,
                      color: 'var(--muted-foreground, #8b949e)',
                    }}
                  >
                    {card.stat.count}/{system.processes.length} processes
                  </div>
                </div>
              ))}
            </div>
          )}

          {mode === 'flow' && flowView === 'turtle' ? (
            <FullTurtleView
              system={system}
              process={selectedProcess}
              heatmapEnabled={heatmapEnabled}
              onBackToCanvas={() => setFlowView('canvas')}
              onSelectProcess={(id) => setSelectedProcessId(id)}
              onUpdateField={handleUpdateField}
              onAddOrLinkItem={handleAddOrLinkItem}
              onRemoveItem={handleRemoveItem}
              onNewLinkedProcess={(outputId) =>
                setModal({ kind: 'new_process', prelinkOutputId: outputId })
              }
              onConnectOutput={(sourceProcessId, outputId) =>
                handleOpenConnectorModal({ sourceProcessId, sourceOutputId: outputId })
              }
              onDeleteManualLink={handleDeleteManualLink}
              onDeleteProcess={handleRequestDeleteProcess}
              onJumpUtilization={handleJumpUtilization}
            />
          ) : mode === 'flow' && flowView === 'flowchart' ? (
            <GranularFlowchartView
              system={system}
              selectedProcessId={selectedProcess?.id ?? null}
              onSelectProcess={(id) => setSelectedProcessId(id)}
              onOpenFullTurtle={(id) => {
                setSelectedProcessId(id);
                setMode('flow');
                setFlowView('turtle');
              }}
              onUpdateActivity={handleUpdateActivity}
              onAddActivity={handleAddActivity}
              onDeleteActivity={handleDeleteActivity}
              onMoveActivity={handleMoveActivity}
              onTransferActivityToProcess={handleTransferActivityToProcess}
              onUpdateGranularLayout={handleUpdateGranularLayout}
              onOpenNewProcessModal={() => setModal({ kind: 'new_process' })}
              onOpenConnectorModal={handleOpenConnectorModal}
              onDeleteManualLink={handleDeleteManualLink}
              onRequestDeleteAutoLink={handleRequestDeleteAutoLink}
              onDeleteProcess={handleRequestDeleteProcess}
            />
          ) : mode === 'utilization' && utilView === 'matrix' ? (
            <UsageMatrixView
              system={system}
              categoryFilter={utilCategory}
              searchQuery={utilSearch}
              onToggleAssignment={handleToggleMatrixAssignment}
              onOpenTurtle={(id) => {
                setSelectedProcessId(id);
                setMode('flow');
                setFlowView('turtle');
              }}
            />
          ) : (
            <ReactFlowProvider>
              <FlowCanvas
                projectId={activeProject.id}
                system={system}
                mode={mode}
                showMode={showMode}
                shellFlowchartMode={shellFlowchartMode}
                heatmapEnabled={heatmapEnabled}
                connectorMode={connectorMode}
                selectedProcessId={selectedProcess?.id ?? null}
                utilSelectedIds={utilSelectedIds}
                utilShowAllCategory={utilShowAllCategory}
                utilCategory={utilCategory}
                getSavedFlowState={getSavedFlowState}
                onSaveFlowViewport={saveFlowViewport}
                onSaveFlowPositions={saveFlowPositions}
                onChangeShowMode={setShowMode}
                onToggleShellFlowchartMode={toggleShellFlowchartMode}
                onToggleHeatmap={toggleHeatmap}
                onToggleConnector={toggleConnectorMode}
                onOpenConnectorModal={handleOpenConnectorModal}
                onDeleteManualLink={handleDeleteManualLink}
                onRequestDeleteAutoLink={handleRequestDeleteAutoLink}
                onSelectProcess={(id) => {
                  setSelectedProcessId(id);
                  setInspectorOpen(true);
                }}
                onOpenFullTurtle={(id) => {
                  setSelectedProcessId(id);
                  setMode('flow');
                  setFlowView('turtle');
                }}
                onDeleteProcess={handleRequestDeleteProcess}
                onJumpUtilization={handleJumpUtilization}
                onConnectUtilization={handleConnectUtilization}
                onNotify={notify}
              />
            </ReactFlowProvider>
          )}
        </main>

        {mode === 'flow' && flowView === 'canvas' && inspectorOpen && selectedProcess && (
          <TurtleInspectorDrawer
            system={system}
            process={selectedProcess}
            onClose={() => setInspectorOpen(false)}
            onOpenFullTurtle={(id) => {
              setSelectedProcessId(id);
              setFlowView('turtle');
            }}
            onSelectProcess={(id) => setSelectedProcessId(id)}
            onUpdateField={handleUpdateField}
            onAddOrLinkItem={handleAddOrLinkItem}
            onRemoveItem={handleRemoveItem}
            onDuplicateProcess={handleDuplicateProcess}
            onDeleteProcess={handleRequestDeleteProcess}
            onNewLinkedProcess={(outputId) =>
              setModal({ kind: 'new_process', prelinkOutputId: outputId })
            }
            onConnectOutput={(sourceProcessId, outputId) =>
              handleOpenConnectorModal({ sourceProcessId, sourceOutputId: outputId })
            }
            onDeleteManualLink={handleDeleteManualLink}
            onJumpUtilization={handleJumpUtilization}
          />
        )}
      </div>

      <ConnectorModal
        open={connectorModalOpen}
        draft={connectorDraft}
        system={system}
        onClose={() => setConnectorModalOpen(false)}
        onWeaveConnection={handleWeaveConnection}
        onDeleteManualLink={handleDeleteManualLink}
      />

      <QuickSearchModal
        open={quickSearchOpen}
        system={system}
        onClose={() => setQuickSearchOpen(false)}
        onSelectProcess={(id) => {
          setSelectedProcessId(id);
          setMode('flow');
          setInspectorOpen(true);
        }}
        onJumpUtilization={handleJumpUtilization}
      />

      <SystemModals
        modal={modal}
        system={system}
        onClose={() => setModal({ kind: 'none' })}
        onCreateProcess={handleCreateProcess}
        onCreateProject={handleCreateProject}
        onAddCatalogDirect={(category, name, detail) => {
          if (
            system.catalog.some(
              (item) =>
                item.category === category && item.name.toLowerCase() === name.toLowerCase(),
            )
          ) {
            notify('Item already exists in this registry');
            return;
          }
          setSystem((prev) => ({
            ...prev,
            catalog: [
              ...prev.catalog,
              { id: createId(category), category, name, detail },
            ],
          }));
          notify(`Added "${name}" to ${CATEGORY_META[category].shortLabel}`);
        }}
        onUpdateCatalogItem={(itemId, name, detail) => {
          setSystem((prev) => ({
            ...prev,
            catalog: prev.catalog.map((item) =>
              item.id === itemId ? { ...item, name, detail } : item,
            ),
          }));
        }}
        onDeleteCatalogItem={(itemId) => {
          setSystem((prev) => ({
            ...prev,
            catalog: prev.catalog.filter((item) => item.id !== itemId),
            processes: prev.processes.map((proc) => ({
              ...proc,
              inputs: proc.inputs.filter((id) => id !== itemId),
              outputs: proc.outputs.filter((id) => id !== itemId),
              resources: proc.resources.filter((id) => id !== itemId),
              people: proc.people.filter((id) => id !== itemId),
              methods: proc.methods.filter((id) => id !== itemId),
              criteria: proc.criteria.filter((id) => id !== itemId),
            })),
            manualLinks: (prev.manualLinks ?? []).filter(
              (link) => link.sourceOutputId !== itemId && link.targetInputId !== itemId,
            ),
          }));
          setUtilSelectedIds((prev) => prev.filter((id) => id !== itemId));
          notify('Removed item from shared registry');
        }}
        onSwitchRegistryCategory={(category) => setModal({ kind: 'registry', category })}
        onRenameSystem={(name) => setSystem((prev) => ({ ...prev, systemName: name }))}
        onConfirmDeleteAutoLink={handleConfirmDeleteAutoLink}
        onConfirmDeleteProcess={handleDeleteProcess}
        onNotify={notify}
      />

      <FirebaseModal
        open={firebaseModalOpen}
        config={firebaseConfigState?.config ?? null}
        configSource={firebaseConfigState?.source ?? null}
        status={cloudStatus}
        errorMessage={cloudError}
        lastSyncedAt={lastCloudSyncAt}
        localProjectCount={workspace.projects.length}
        onClose={() => setFirebaseModalOpen(false)}
        onConnect={handleConnectFirebase}
        onDisconnect={handleDisconnectFirebase}
        onPushNow={handlePushCloudNow}
        onPullNow={handlePullCloudNow}
        onNotify={notify}
      />

      {toast && (
        <div className="tf-toast" role="status">
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: 99,
              background: 'var(--primary, #22c55e)',
            }}
          />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
