import { Cable, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { CATEGORY_META, type WorkspaceMode } from '../types/turtle';

interface ConnectorKeyProps {
  mode: WorkspaceMode;
  expanded: boolean;
  onToggle: () => void;
}

function ConnectorSwatch({
  color,
  dashed = false,
  moving = false,
  glow = false,
  particle = false,
}: {
  color: string;
  dashed?: boolean;
  moving?: boolean;
  glow?: boolean;
  particle?: boolean;
}) {
  return (
    <svg
      width="36"
      height="14"
      viewBox="0 0 36 14"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0, overflow: 'visible' }}
    >
      <line
        x1="1"
        y1="7"
        x2="28"
        y2="7"
        stroke={color}
        strokeWidth={glow ? 2.6 : 2}
        strokeDasharray={dashed ? '5 3' : undefined}
        strokeLinecap="round"
        className={moving ? 'tf-edge-dashed-moving' : undefined}
        style={glow ? { filter: `drop-shadow(0 0 4px ${color})` } : undefined}
      />
      {particle && <circle cx="14" cy="7" r="2.6" fill="#86efac" stroke="#22c55e" strokeWidth="0.9" />}
      <path d="M 25 3.5 L 33 7 L 25 10.5 z" fill={color} />
    </svg>
  );
}

export function ConnectorKey({ mode, expanded, onToggle }: ConnectorKeyProps) {
  if (!expanded) {
    return (
      <button
        type="button"
        className="tf-connector-key-pill"
        onClick={onToggle}
        title="Show Connector Key"
        aria-expanded={false}
      >
        <Cable size={12} style={{ color: '#60a5fa' }} />
        <span>Connector Key</span>
        <ChevronUp size={12} style={{ color: 'var(--muted-foreground, #8b949e)' }} />
      </button>
    );
  }

  return (
    <aside className="tf-connector-key" aria-label="Connector Key">
      <div className="tf-connector-key-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
          <Cable size={12} style={{ color: '#60a5fa', flexShrink: 0 }} />
          <span>Connector Key</span>
        </div>
        <button
          type="button"
          className="tf-icon-btn"
          style={{ padding: 2 }}
          title="Collapse Connector Key"
          aria-expanded={true}
          onClick={onToggle}
        >
          <ChevronDown size={13} />
        </button>
      </div>

      {mode === 'flow' ? (
        <>
          <div className="tf-connector-key-list">
            <div className="tf-connector-key-row">
              <ConnectorSwatch color="#38bdf8" />
              <div className="tf-connector-key-text">
                <strong>Auto-Linked I/O</strong>
                <span>Same-name I/O (× confirms delete)</span>
              </div>
            </div>

            <div className="tf-connector-key-row">
              <ConnectorSwatch color="#3b82f6" dashed moving />
              <div className="tf-connector-key-text">
                <strong>Manual Link</strong>
                <span>Moving dashed blue (× removes)</span>
              </div>
            </div>

            <div className="tf-connector-key-row">
              <ConnectorSwatch color="#22c55e" glow particle />
              <div className="tf-connector-key-text">
                <strong>Active / Hovered Flow</strong>
                <span>Selected process or hovered link</span>
              </div>
            </div>

            <div className="tf-connector-key-row">
              <ConnectorSwatch color="#60a5fa" dashed />
              <div className="tf-connector-key-text">
                <strong>Live Connector</strong>
                <span>Wire being drawn to target</span>
              </div>
            </div>
          </div>

          <div className="tf-connector-key-ports">
            <span className="tf-key-port-chip">
              <span className="tf-key-dot" style={{ background: '#38bdf8' }} />
              Input
            </span>
            <span className="tf-key-port-chip">
              <span className="tf-key-dot" style={{ background: '#4ade80' }} />
              Output
            </span>
            <span className="tf-key-port-chip">
              <span className="tf-key-plus" aria-hidden="true">
                <Plus size={9} strokeWidth={2.8} />
              </span>
              New I/O
            </span>
          </div>
        </>
      ) : (
        <div className="tf-connector-key-list">
          {(['io', 'resource', 'people', 'method', 'criteria'] as const).map((cat) => (
            <div key={cat} className="tf-connector-key-row">
              <ConnectorSwatch color={CATEGORY_META[cat].colorExpr} />
              <div className="tf-connector-key-text">
                <strong>{CATEGORY_META[cat].shortLabel}</strong>
                <span>{CATEGORY_META[cat].label}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
