import { deleteApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics';
import { getFirestore, type Firestore } from 'firebase/firestore';

export const FIREBASE_CONFIG_STORAGE_KEY = 'arachnoshell_firebase_config_v1';
const FIREBASE_DISCONNECTED_KEY = 'arachnoshell_firebase_disconnected_v1';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
  workspaceId: string;
}

export interface LoadedFirebaseConfig {
  config: FirebaseWebConfig;
  source: 'runtime' | 'env';
}

export function normalizeWorkspaceId(raw?: string): string {
  const cleaned = (raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'default';
}

export function isValidFirebaseConfig(
  cfg: Partial<FirebaseWebConfig> | null | undefined,
): cfg is FirebaseWebConfig {
  return Boolean(
    cfg &&
      typeof cfg.apiKey === 'string' &&
      cfg.apiKey.trim().length > 0 &&
      typeof cfg.projectId === 'string' &&
      cfg.projectId.trim().length > 0 &&
      typeof cfg.appId === 'string' &&
      cfg.appId.trim().length > 0,
  );
}

export function getEnvFirebaseConfig(): FirebaseWebConfig | null {
  const env = import.meta.env;
  const candidate: Partial<FirebaseWebConfig> = {
    apiKey: typeof env.VITE_FIREBASE_API_KEY === 'string' ? env.VITE_FIREBASE_API_KEY.trim() : '',
    authDomain:
      typeof env.VITE_FIREBASE_AUTH_DOMAIN === 'string' ? env.VITE_FIREBASE_AUTH_DOMAIN.trim() : '',
    projectId:
      typeof env.VITE_FIREBASE_PROJECT_ID === 'string' ? env.VITE_FIREBASE_PROJECT_ID.trim() : '',
    storageBucket:
      typeof env.VITE_FIREBASE_STORAGE_BUCKET === 'string'
        ? env.VITE_FIREBASE_STORAGE_BUCKET.trim()
        : '',
    messagingSenderId:
      typeof env.VITE_FIREBASE_MESSAGING_SENDER_ID === 'string'
        ? env.VITE_FIREBASE_MESSAGING_SENDER_ID.trim()
        : '',
    appId: typeof env.VITE_FIREBASE_APP_ID === 'string' ? env.VITE_FIREBASE_APP_ID.trim() : '',
    measurementId:
      typeof env.VITE_FIREBASE_MEASUREMENT_ID === 'string'
        ? env.VITE_FIREBASE_MEASUREMENT_ID.trim()
        : '',
    workspaceId: normalizeWorkspaceId(
      typeof env.VITE_FIREBASE_WORKSPACE_ID === 'string'
        ? env.VITE_FIREBASE_WORKSPACE_ID
        : 'default',
    ),
  };

  if (!isValidFirebaseConfig(candidate)) return null;

  return {
    apiKey: candidate.apiKey,
    authDomain: candidate.authDomain || `${candidate.projectId}.firebaseapp.com`,
    projectId: candidate.projectId,
    storageBucket: candidate.storageBucket || `${candidate.projectId}.firebasestorage.app`,
    messagingSenderId: candidate.messagingSenderId || '',
    appId: candidate.appId,
    measurementId: candidate.measurementId || undefined,
    workspaceId: normalizeWorkspaceId(candidate.workspaceId),
  };
}

export function loadFirebaseConfig(): LoadedFirebaseConfig | null {
  try {
    const raw = localStorage.getItem(FIREBASE_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FirebaseWebConfig>;
      if (isValidFirebaseConfig(parsed)) {
        return {
          source: 'runtime',
          config: {
            apiKey: parsed.apiKey.trim(),
            authDomain: parsed.authDomain?.trim() || `${parsed.projectId.trim()}.firebaseapp.com`,
            projectId: parsed.projectId.trim(),
            storageBucket:
              parsed.storageBucket?.trim() || `${parsed.projectId.trim()}.firebasestorage.app`,
            messagingSenderId: parsed.messagingSenderId?.trim() || '',
            appId: parsed.appId.trim(),
            measurementId: parsed.measurementId?.trim() || undefined,
            workspaceId: normalizeWorkspaceId(parsed.workspaceId),
          },
        };
      }
    }

    if (localStorage.getItem(FIREBASE_DISCONNECTED_KEY) === '1') {
      return null;
    }
  } catch {
    // Ignore storage access errors
  }

  const envConfig = getEnvFirebaseConfig();
  if (envConfig) {
    return { source: 'env', config: envConfig };
  }

  return null;
}

export function saveFirebaseConfig(config: FirebaseWebConfig): FirebaseWebConfig {
  const normalized: FirebaseWebConfig = {
    apiKey: config.apiKey.trim(),
    authDomain: config.authDomain.trim() || `${config.projectId.trim()}.firebaseapp.com`,
    projectId: config.projectId.trim(),
    storageBucket: config.storageBucket.trim() || `${config.projectId.trim()}.firebasestorage.app`,
    messagingSenderId: config.messagingSenderId.trim(),
    appId: config.appId.trim(),
    measurementId: config.measurementId?.trim() || undefined,
    workspaceId: normalizeWorkspaceId(config.workspaceId),
  };

  try {
    localStorage.setItem(FIREBASE_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
    localStorage.removeItem(FIREBASE_DISCONNECTED_KEY);
  } catch {
    // Ignore quota errors
  }
  return normalized;
}

export function clearFirebaseConfig(): void {
  try {
    localStorage.removeItem(FIREBASE_CONFIG_STORAGE_KEY);
    if (getEnvFirebaseConfig()) {
      localStorage.setItem(FIREBASE_DISCONNECTED_KEY, '1');
    } else {
      localStorage.removeItem(FIREBASE_DISCONNECTED_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Safely parses either JSON or the JS `const firebaseConfig = { ... };` snippet
 * copied directly from Firebase Console -> Project Settings -> Your Apps.
 */
export function parseFirebaseConfigSnippet(raw: string): Partial<FirebaseWebConfig> | null {
  const text = raw.trim();
  if (!text) return null;

  const extractField = (key: string): string => {
    const regex = new RegExp(`["']?${key}["']?\\s*:\\s*["'\`]([^"'\`]+)["'\`]`, 'i');
    const match = text.match(regex);
    return match ? match[1].trim() : '';
  };

  const apiKey = extractField('apiKey');
  const authDomain = extractField('authDomain');
  const projectId = extractField('projectId');
  const storageBucket = extractField('storageBucket');
  const messagingSenderId = extractField('messagingSenderId');
  const appId = extractField('appId');
  const measurementId = extractField('measurementId');
  const workspaceId = extractField('workspaceId');

  if (!apiKey && !projectId && !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    measurementId: measurementId || undefined,
    workspaceId: workspaceId || undefined,
  };
}

export function buildEnvSnippet(config: FirebaseWebConfig): string {
  const lines = [
    `VITE_FIREBASE_API_KEY=${config.apiKey}`,
    `VITE_FIREBASE_AUTH_DOMAIN=${config.authDomain}`,
    `VITE_FIREBASE_PROJECT_ID=${config.projectId}`,
    `VITE_FIREBASE_STORAGE_BUCKET=${config.storageBucket}`,
    `VITE_FIREBASE_MESSAGING_SENDER_ID=${config.messagingSenderId}`,
    `VITE_FIREBASE_APP_ID=${config.appId}`,
  ];
  if (config.measurementId) {
    lines.push(`VITE_FIREBASE_MEASUREMENT_ID=${config.measurementId}`);
  }
  lines.push(`VITE_FIREBASE_WORKSPACE_ID=${normalizeWorkspaceId(config.workspaceId)}`);
  return lines.join('\n');
}

let activeSignature: string | null = null;
let activeApp: FirebaseApp | null = null;
let activeDb: Firestore | null = null;

function configSignature(config: FirebaseWebConfig): string {
  return `${config.projectId}::${config.apiKey}::${config.appId}::${config.measurementId ?? ''}`;
}

export async function getOrInitFirestore(config: FirebaseWebConfig): Promise<Firestore> {
  const sig = configSignature(config);
  if (activeDb && activeSignature === sig) {
    return activeDb;
  }

  await teardownFirebase();

  const appName = `arachnoshell_${config.projectId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const existing = getApps().find((a) => a.name === appName);
  if (existing) {
    try {
      await deleteApp(existing);
    } catch {
      // Ignore cleanup errors
    }
  }

  const app = initializeApp(
    {
      apiKey: config.apiKey,
      authDomain: config.authDomain,
      projectId: config.projectId,
      storageBucket: config.storageBucket || undefined,
      messagingSenderId: config.messagingSenderId || undefined,
      appId: config.appId,
      measurementId: config.measurementId || undefined,
    },
    appName,
  );

  // Initialize Analytics safely when measurementId is present and browser supports it
  if (config.measurementId) {
    void isAnalyticsSupported()
      .then((supported) => {
        if (supported && activeApp === app) {
          getAnalytics(app);
        }
      })
      .catch(() => {
        // Ignore Analytics failures in offline or restricted environments
      });
  }

  const db = getFirestore(app);
  activeApp = app;
  activeDb = db;
  activeSignature = sig;
  return db;
}

export async function teardownFirebase(): Promise<void> {
  const prevApp = activeApp;
  activeApp = null;
  activeDb = null;
  activeSignature = null;
  if (prevApp) {
    try {
      await deleteApp(prevApp);
    } catch {
      // Ignore teardown errors
    }
  }
}
