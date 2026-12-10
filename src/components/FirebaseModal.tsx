import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { CloudSyncStatus } from '../lib/cloudSync';
import {
  buildEnvSnippet,
  isValidFirebaseConfig,
  normalizeWorkspaceId,
  parseFirebaseConfigSnippet,
  type FirebaseWebConfig,
} from '../lib/firebase';

const FIRESTORE_RULES_SNIPPET = `rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    match /workspaces/{workspaceId} {
      allow read, write: if true;

      match /projects/{projectId} {
        allow read, write: if true;
      }
    }

    match /{document=**} {
      allow read, write: if false;
    }
  }
}`;

export interface FirebaseModalProps {
  open: boolean;
  config: FirebaseWebConfig | null;
  configSource: 'runtime' | 'env' | null;
  status: CloudSyncStatus;
  errorMessage: string | null;
  lastSyncedAt: string | null;
  localProjectCount: number;
  onClose: () => void;
  onConnect: (config: FirebaseWebConfig) => void;
  onDisconnect: () => void;
  onPushNow: () => void;
  onPullNow: () => void;
  onNotify: (message: string) => void;
}

export function FirebaseModal({
  open,
  config,
  configSource,
  status,
  errorMessage,
  lastSyncedAt,
  localProjectCount,
  onClose,
  onConnect,
  onDisconnect,
  onPushNow,
  onPullNow,
  onNotify,
}: FirebaseModalProps) {
  const [pasteText, setPasteText] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [authDomain, setAuthDomain] = useState('');
  const [projectId, setProjectId] = useState('');
  const [storageBucket, setStorageBucket] = useState('');
  const [messagingSenderId, setMessagingSenderId] = useState('');
  const [appId, setAppId] = useState('');
  const [measurementId, setMeasurementId] = useState('');
  const [workspaceId, setWorkspaceId] = useState('default');
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPasteText('');
    setApiKey(config?.apiKey ?? '');
    setAuthDomain(config?.authDomain ?? '');
    setProjectId(config?.projectId ?? '');
    setStorageBucket(config?.storageBucket ?? '');
    setMessagingSenderId(config?.messagingSenderId ?? '');
    setAppId(config?.appId ?? '');
    setMeasurementId(config?.measurementId ?? '');
    setWorkspaceId(config?.workspaceId ?? 'default');
    setGuideOpen(!config);
  }, [open, config]);

  if (!open) return null;

  const draftConfig: FirebaseWebConfig = {
    apiKey: apiKey.trim(),
    authDomain: authDomain.trim() || (projectId.trim() ? `${projectId.trim()}.firebaseapp.com` : ''),
    projectId: projectId.trim(),
    storageBucket:
      storageBucket.trim() || (projectId.trim() ? `${projectId.trim()}.firebasestorage.app` : ''),
    messagingSenderId: messagingSenderId.trim(),
    appId: appId.trim(),
    measurementId: measurementId.trim() || undefined,
    workspaceId: normalizeWorkspaceId(workspaceId),
  };

  const canConnect = isValidFirebaseConfig(draftConfig);
  const isConnected = Boolean(config);

  const handleParsePaste = () => {
    const parsed = parseFirebaseConfigSnippet(pasteText);
    if (!parsed) {
      onNotify('Could not find apiKey / projectId / appId in pasted snippet');
      return;
    }
    if (parsed.apiKey) setApiKey(parsed.apiKey);
    if (parsed.authDomain) setAuthDomain(parsed.authDomain);
    if (parsed.projectId) setProjectId(parsed.projectId);
    if (parsed.storageBucket) setStorageBucket(parsed.storageBucket);
    if (parsed.messagingSenderId) setMessagingSenderId(parsed.messagingSenderId);
    if (parsed.appId) setAppId(parsed.appId);
    if (parsed.measurementId) setMeasurementId(parsed.measurementId);
    if (parsed.workspaceId) setWorkspaceId(parsed.workspaceId);
    setPasteText('');
    onNotify('Filled Firebase fields from snippet');
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Copied ${label} to clipboard`);
    } catch {
      onNotify(`Could not copy ${label}`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConnect) return;
    onConnect(draftConfig);
  };

  const statusMeta =
    status === 'synced'
      ? {
          icon: <CheckCircle2 size={15} style={{ color: '#22c55e', flexShrink: 0 }} />,
          title: `Connected to "${config?.projectId}"`,
          tone: 'synced',
        }
      : status === 'connecting' || status === 'saving'
        ? {
            icon: <Loader2 size={15} className="tf-spin" style={{ color: '#38bdf8', flexShrink: 0 }} />,
            title: status === 'connecting' ? 'Connecting to Firestore…' : 'Syncing changes to Firestore…',
            tone: 'syncing',
          }
        : status === 'error'
          ? {
              icon: <AlertTriangle size={15} style={{ color: '#f59e0b', flexShrink: 0 }} />,
              title: 'Firestore Sync Error',
              tone: 'error',
            }
          : {
              icon: <CloudOff size={15} style={{ color: 'var(--muted-foreground, #8b949e)', flexShrink: 0 }} />,
              title: 'Local Storage Only (Not Connected)',
              tone: 'local',
            };

  return (
    <div className="tf-overlay" onClick={onClose}>
      <div
        className="tf-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tf-firebase-modal-title"
        style={{ maxWidth: 620 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tf-drawer-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cloud size={16} style={{ color: '#38bdf8' }} />
            <span id="tf-firebase-modal-title" style={{ fontWeight: 700, fontSize: 14 }}>
              Firebase Cloud Sync (Firestore)
            </span>
          </div>
          <button type="button" className="tf-icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div
          style={{
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            fontSize: 12,
            overflowY: 'auto',
            maxHeight: 'calc(88vh - 54px)',
          }}
        >
          {/* Live status banner */}
          <div className={`tf-cloud-status-card tf-cloud-status-${statusMeta.tone}`}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
              {statusMeta.icon}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{statusMeta.title}</div>
                <div
                  style={{
                    color: 'var(--muted-foreground, #8b949e)',
                    marginTop: 2,
                    lineHeight: 1.4,
                  }}
                >
                  {status === 'error' && errorMessage ? (
                    <span style={{ color: '#fde68a' }}>{errorMessage}</span>
                  ) : isConnected ? (
                    <>
                      Workspace: <code>workspaces/{config?.workspaceId}</code>
                      {configSource === 'env' ? ' · Loaded from build env' : ' · Saved in browser'}
                      {lastSyncedAt ? ` · Last synced ${new Date(lastSyncedAt).toLocaleTimeString()}` : ''}
                    </>
                  ) : (
                    <>
                      Open testing mode — direct real-time Firestore sync (no login required).{' '}
                      {localProjectCount} local {localProjectCount === 1 ? 'project' : 'projects'} ready to sync.
                    </>
                  )}
                </div>
              </div>
            </div>

            {isConnected && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                <button
                  type="button"
                  className="tf-btn"
                  style={{ padding: '5px 9px' }}
                  onClick={onPushNow}
                >
                  <Upload size={12} />
                  <span>Push Local → Cloud</span>
                </button>
                <button
                  type="button"
                  className="tf-btn"
                  style={{ padding: '5px 9px' }}
                  onClick={onPullNow}
                >
                  <Download size={12} />
                  <span>Pull Cloud → Local</span>
                </button>
                <button
                  type="button"
                  className="tf-btn"
                  style={{ padding: '5px 9px' }}
                  onClick={() => void handleCopyText(buildEnvSnippet(draftConfig), '.env snippet')}
                >
                  <Copy size={12} />
                  <span>Copy .env</span>
                </button>
                <button
                  type="button"
                  className="tf-btn"
                  style={{
                    padding: '5px 9px',
                    marginLeft: 'auto',
                    borderColor: 'color-mix(in srgb, #ef4444 45%, var(--border, #262e3d))',
                    color: '#fca5a5',
                  }}
                  onClick={onDisconnect}
                >
                  <CloudOff size={12} />
                  <span>Disconnect</span>
                </button>
              </div>
            )}
          </div>

          {/* Quick paste from Firebase Console */}
          <div className="tf-cloud-box">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 6,
              }}
            >
              <label
                htmlFor="tf-fb-paste"
                style={{ fontWeight: 600, color: 'var(--foreground, #e6edf3)' }}
              >
                Quick Paste Firebase Config Snippet
              </label>
              <button
                type="button"
                className="tf-btn"
                style={{ padding: '3px 8px', fontSize: 11 }}
                disabled={!pasteText.trim()}
                onClick={handleParsePaste}
              >
                <Sparkles size={11} />
                <span>Auto-Fill Fields</span>
              </button>
            </div>
            <textarea
              id="tf-fb-paste"
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`Paste const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." }; from Firebase Console`}
              className="tf-input"
              style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 11 }}
            />
          </div>

          {/* Structured Firebase config form */}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="tf-field-label" htmlFor="tf-fb-project">
                  Project ID *
                </label>
                <input
                  id="tf-fb-project"
                  type="text"
                  required
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  placeholder="my-arachnoshell-app"
                  className="tf-input"
                />
              </div>
              <div>
                <label className="tf-field-label" htmlFor="tf-fb-workspace">
                  Workspace Room ID
                </label>
                <input
                  id="tf-fb-workspace"
                  type="text"
                  value={workspaceId}
                  onChange={(e) => setWorkspaceId(e.target.value)}
                  placeholder="default"
                  className="tf-input"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="tf-field-label" htmlFor="tf-fb-apikey">
                  API Key *
                </label>
                <input
                  id="tf-fb-apikey"
                  type="text"
                  required
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="AIzaSy..."
                  className="tf-input"
                />
              </div>
              <div>
                <label className="tf-field-label" htmlFor="tf-fb-appid">
                  App ID *
                </label>
                <input
                  id="tf-fb-appid"
                  type="text"
                  required
                  value={appId}
                  onChange={(e) => setAppId(e.target.value)}
                  placeholder="1:123456789:web:abcdef"
                  className="tf-input"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="tf-field-label" htmlFor="tf-fb-domain">
                  Auth Domain
                </label>
                <input
                  id="tf-fb-domain"
                  type="text"
                  value={authDomain}
                  onChange={(e) => setAuthDomain(e.target.value)}
                  placeholder={projectId ? `${projectId}.firebaseapp.com` : 'project.firebaseapp.com'}
                  className="tf-input"
                />
              </div>
              <div>
                <label className="tf-field-label" htmlFor="tf-fb-bucket">
                  Storage Bucket
                </label>
                <input
                  id="tf-fb-bucket"
                  type="text"
                  value={storageBucket}
                  onChange={(e) => setStorageBucket(e.target.value)}
                  placeholder={
                    projectId ? `${projectId}.firebasestorage.app` : 'project.firebasestorage.app'
                  }
                  className="tf-input"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="tf-field-label" htmlFor="tf-fb-sender">
                  Messaging Sender ID (optional)
                </label>
                <input
                  id="tf-fb-sender"
                  type="text"
                  value={messagingSenderId}
                  onChange={(e) => setMessagingSenderId(e.target.value)}
                  placeholder="123456789012"
                  className="tf-input"
                />
              </div>
              <div>
                <label className="tf-field-label" htmlFor="tf-fb-measurement">
                  Measurement ID (Analytics, optional)
                </label>
                <input
                  id="tf-fb-measurement"
                  type="text"
                  value={measurementId}
                  onChange={(e) => setMeasurementId(e.target.value)}
                  placeholder="G-XXXXXXXXXX"
                  className="tf-input"
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button type="button" className="tf-btn" onClick={onClose}>
                Close
              </button>
              <button
                type="submit"
                className="tf-btn tf-btn-primary"
                disabled={!canConnect}
              >
                <RefreshCw size={13} />
                <span>{isConnected ? 'Update & Reconnect' : 'Connect & Sync to Firebase'}</span>
              </button>
            </div>
          </form>

          {/* Collapsible 3-step Firebase setup guide */}
          <div className="tf-cloud-box">
            <button
              type="button"
              onClick={() => setGuideOpen((prev) => !prev)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'transparent',
                border: 'none',
                color: 'var(--foreground, #e6edf3)',
                fontWeight: 700,
                fontSize: 12,
                cursor: 'pointer',
                padding: 0,
              }}
            >
              <span>3-Step Firebase Console Setup Guide (Open Testing Mode)</span>
              {guideOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {guideOpen && (
              <div
                style={{
                  marginTop: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  color: 'var(--muted-foreground, #8b949e)',
                  lineHeight: 1.45,
                }}
              >
                <div>
                  <strong style={{ color: 'var(--foreground, #e6edf3)' }}>
                    1. Create Firestore Database:
                  </strong>{' '}
                  In Firebase Console, open your project → <strong>Build → Firestore Database → Create database</strong> (Production or Test mode).
                </div>
                <div>
                  <strong style={{ color: 'var(--foreground, #e6edf3)' }}>
                    2. Publish Firestore Rules:
                  </strong>{' '}
                  Open the <strong>Rules</strong> tab in Firestore and paste these rules (also saved in{' '}
                  <code>firestore.rules</code>):
                  <div style={{ marginTop: 6, position: 'relative' }}>
                    <pre className="tf-cloud-code">{FIRESTORE_RULES_SNIPPET}</pre>
                    <button
                      type="button"
                      className="tf-btn"
                      style={{
                        position: 'absolute',
                        top: 6,
                        right: 6,
                        padding: '3px 7px',
                        fontSize: 11,
                      }}
                      onClick={() => void handleCopyText(FIRESTORE_RULES_SNIPPET, 'Firestore rules')}
                    >
                      <Copy size={11} />
                      <span>Copy Rules</span>
                    </button>
                  </div>
                </div>
                <div>
                  <strong style={{ color: 'var(--foreground, #e6edf3)' }}>
                    3. Register Web App &amp; Paste Config:
                  </strong>{' '}
                  Go to <strong>Project Settings → General → Your apps → Add app (Web &lt;/&gt;)</strong>, copy the{' '}
                  <code>firebaseConfig</code> snippet, and paste it into the Quick Paste box above (or set{' '}
                  <code>VITE_FIREBASE_*</code> variables in GitHub Actions so GitHub Pages auto-connects for every tester).
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
