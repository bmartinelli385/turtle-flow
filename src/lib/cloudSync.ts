import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import type { ProjectRecord } from '../types/turtle';
import type { ProjectsWorkspaceState } from './projects';

export type CloudSyncStatus = 'local' | 'connecting' | 'synced' | 'saving' | 'error';

export const CLOUD_CLIENT_ID = `client_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;

interface CloudProjectDoc extends ProjectRecord {
  _writerId?: string;
  _updatedMs?: number;
}

interface CloudWorkspaceMetaDoc {
  activeProjectId?: string;
  updatedAt?: string;
  appName?: string;
  _writerId?: string;
}

/**
 * Recursively strip `undefined` values because Firestore rejects `undefined` fields.
 */
export function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = sanitizeForFirestore(v);
      }
    }
    return out as T;
  }
  return value;
}

function parseProjectDoc(raw: unknown): ProjectRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<CloudProjectDoc>;
  if (
    typeof candidate.id !== 'string' ||
    !candidate.system ||
    !Array.isArray(candidate.system.processes) ||
    !Array.isArray(candidate.system.catalog)
  ) {
    return null;
  }

  return {
    id: candidate.id,
    name: candidate.name || candidate.system.systemName || 'Untitled Project',
    description: candidate.description,
    createdAt: candidate.createdAt || new Date().toISOString(),
    updatedAt: candidate.updatedAt || new Date().toISOString(),
    system: {
      systemName: candidate.system.systemName || candidate.name || 'Untitled Project',
      catalog: candidate.system.catalog,
      processes: candidate.system.processes,
      manualLinks: Array.isArray(candidate.system.manualLinks)
        ? candidate.system.manualLinks
        : [],
      granularLayout: candidate.system.granularLayout,
    },
  };
}

export function formatFirestoreError(err: unknown): string {
  if (!err || typeof err !== 'object') {
    return 'Unable to connect to Firestore.';
  }
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  const message = 'message' in err ? String((err as { message?: unknown }).message) : '';

  if (code === 'permission-denied') {
    return 'Permission denied by Firestore rules. Copy the rules from firestore.rules into Firebase Console -> Firestore -> Rules.';
  }
  if (code === 'not-found' || message.includes('NOT_FOUND')) {
    return 'Firestore database not found. Create a Cloud Firestore database in Firebase Console first.';
  }
  if (code === 'unavailable') {
    return 'Firestore is temporarily unreachable (offline or network blocked). Changes remain saved locally.';
  }
  if (code === 'invalid-argument' || message.includes('API key')) {
    return 'Invalid Firebase configuration (check apiKey, projectId, and appId).';
  }
  return message || code || 'Firestore sync error.';
}

export async function pushWorkspaceToCloud(
  db: Firestore,
  workspaceId: string,
  workspace: ProjectsWorkspaceState,
): Promise<void> {
  const projectsCol = collection(db, 'workspaces', workspaceId, 'projects');
  const metaRef = doc(db, 'workspaces', workspaceId);

  const existingSnap = await getDocs(projectsCol);
  const nextIds = new Set(workspace.projects.map((p) => p.id));

  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  for (const project of workspace.projects) {
    const ref = doc(projectsCol, project.id);
    const payload: CloudProjectDoc = sanitizeForFirestore({
      ...project,
      _writerId: CLOUD_CLIENT_ID,
      _updatedMs: nowMs,
    });
    batch.set(ref, payload);
  }

  for (const existingDoc of existingSnap.docs) {
    if (!nextIds.has(existingDoc.id)) {
      batch.delete(existingDoc.ref);
    }
  }

  const metaPayload: CloudWorkspaceMetaDoc = {
    activeProjectId: workspace.activeProjectId,
    updatedAt: nowIso,
    appName: 'ArachnoShell',
    _writerId: CLOUD_CLIENT_ID,
  };
  batch.set(metaRef, metaPayload, { merge: true });

  await batch.commit();
}

export async function pullWorkspaceFromCloud(
  db: Firestore,
  workspaceId: string,
): Promise<ProjectsWorkspaceState | null> {
  const projectsCol = collection(db, 'workspaces', workspaceId, 'projects');
  const metaRef = doc(db, 'workspaces', workspaceId);

  const [projectsSnap, metaSnap] = await Promise.all([getDocs(projectsCol), getDoc(metaRef)]);

  const projects: ProjectRecord[] = [];
  for (const docSnap of projectsSnap.docs) {
    const parsed = parseProjectDoc(docSnap.data());
    if (parsed) projects.push(parsed);
  }

  if (projects.length === 0) {
    return null;
  }

  projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const metaData = metaSnap.exists() ? (metaSnap.data() as CloudWorkspaceMetaDoc) : undefined;
  const activeProjectId =
    metaData?.activeProjectId && projects.some((p) => p.id === metaData.activeProjectId)
      ? metaData.activeProjectId
      : projects[0].id;

  return { projects, activeProjectId };
}

export interface CloudSubscriptionCallbacks {
  onInitialEmpty: () => void;
  onRemoteProjects: (projects: ProjectRecord[], isInitialSnapshot: boolean) => void;
  onSyncedSnapshot: () => void;
  onError: (message: string) => void;
}

export function subscribeToCloudWorkspace(
  db: Firestore,
  workspaceId: string,
  callbacks: CloudSubscriptionCallbacks,
): Unsubscribe {
  const projectsCol = collection(db, 'workspaces', workspaceId, 'projects');
  let handledInitial = false;

  return onSnapshot(
    projectsCol,
    (snapshot) => {
      const isInitial = !handledInitial;
      handledInitial = true;

      if (snapshot.empty) {
        if (isInitial) {
          callbacks.onInitialEmpty();
        } else {
          callbacks.onSyncedSnapshot();
        }
        return;
      }

      // Skip local echo when every changed document was written by this tab
      if (!isInitial) {
        const changes = snapshot.docChanges();
        if (changes.length === 0) {
          callbacks.onSyncedSnapshot();
          return;
        }
        const allSelfEcho = changes.every((change) => {
          const data = change.doc.data() as Partial<CloudProjectDoc>;
          return change.type !== 'removed' && data._writerId === CLOUD_CLIENT_ID;
        });
        if (allSelfEcho) {
          callbacks.onSyncedSnapshot();
          return;
        }
      }

      const projects: ProjectRecord[] = [];
      for (const docSnap of snapshot.docs) {
        const parsed = parseProjectDoc(docSnap.data());
        if (parsed) projects.push(parsed);
      }

      if (projects.length > 0) {
        projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        callbacks.onRemoteProjects(projects, isInitial);
      }
      callbacks.onSyncedSnapshot();
    },
    (err) => {
      callbacks.onError(formatFirestoreError(err));
    },
  );
}
