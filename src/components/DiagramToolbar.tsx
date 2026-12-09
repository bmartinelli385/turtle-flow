import { useReactFlow, useStore } from '@xyflow/react';
import { Cable, Flame, GitBranch, Maximize, Minus, Plus, Sparkles } from 'lucide-react';
import type { NodeShowMode, WorkspaceMode } from '../types/turtle';

interface DiagramToolbarProps {
  mode: WorkspaceMode;
  showMode: NodeShowMode;
  shellFlowchartMode: boolean;
  heatmapEnabled: boolean;
  connectorMode: boolean;
  onChangeShowMode: (mode: NodeShowMode) => void;
  onToggleShellFlowchartMode: () => void;
  onToggleHeatmap: () => void;
  onToggleConnector: () => void;
  onTidyUp: () => void;
}

export function DiagramToolbar({
  mode,
  showMode,
  shellFlowchartMode,
  heatmapEnabled,
  connectorMode,
  onChangeShowMode,
  onToggleShellFlowchartMode,
  onToggleHeatmap,
  onToggleConnector,
  onTidyUp,
}: DiagramToolbarProps) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const zoom = useStore((state) => state.transform[2]);

  return (
    <div className="tf-toolbar" role="toolbar" aria-label="Diagram controls">
      <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <button
          type="button"
          className="tf-icon-btn"
          title="Zoom out"
          onClick={() => zoomOut({ duration: 180 })}
        >
          <Minus size={14} />
        </button>
        <span
          style={{
            fontFamily: 'ui-monospace, monospace',
            fontSize: 12,
            minWidth: 44,
            textAlign: 'center',
            color: 'var(--muted-foreground, #8b949e)',
          }}
        >
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          className="tf-icon-btn"
          title="Zoom in"
          onClick={() => zoomIn({ duration: 180 })}
        >
          <Plus size={14} />
        </button>
      </div>

      <div className="tf-toolbar-sep" />

      <button
        type="button"
        className="tf-btn"
        style={{ padding: '4px 8px' }}
        title="Fit all nodes in view"
        onClick={() => fitView({ padding: 0.16, duration: 240 })}
      >
        <Maximize size={13} />
        <span>Fit</span>
      </button>

      <button
        type="button"
        className="tf-btn"
        style={{ padding: '4px 8px' }}
        title="Run ELK layered auto-layout (Liam Tidy Up)"
        onClick={onTidyUp}
      >
        <Sparkles size={13} />
        <span>Tidy Up</span>
      </button>

      {mode === 'flow' && (
        <button
          type="button"
          className={`tf-btn ${connectorMode ? 'tf-btn-connect-active' : ''}`}
          style={{ padding: '4px 8px' }}
          aria-pressed={connectorMode}
          title="Connector Tool: link an Output to an Input (even with different names)"
          onClick={onToggleConnector}
        >
          <Cable size={13} />
          <span>Connect</span>
        </button>
      )}

      <button
        type="button"
        className={`tf-btn ${heatmapEnabled ? 'tf-btn-heatmap-active' : ''}`}
        style={{ padding: '4px 8px' }}
        aria-pressed={heatmapEnabled}
        title="Toggle relationship & item-count Heatmap aura"
        onClick={onToggleHeatmap}
      >
        <Flame size={13} />
        <span>Heatmap</span>
      </button>

      {mode === 'flow' && (
        <>
          <div className="tf-toolbar-sep" />
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, color: 'var(--muted-foreground, #8b949e)' }}>Show:</span>
            <select
              aria-label="Node detail mode"
              value={showMode}
              onChange={(e) => onChangeShowMode(e.target.value as NodeShowMode)}
              className="tf-input"
              style={{ width: 'auto', padding: '4px 8px' }}
            >
              <option value="IO_HANDLES">Inputs &amp; Outputs</option>
              <option value="FULL_TURTLE">Full Turtle Legs</option>
              <option value="SHELL_ONLY">Shell Only (Compact)</option>
            </select>
            {showMode === 'SHELL_ONLY' && (
              <button
                type="button"
                className={`tf-btn ${shellFlowchartMode ? 'tf-btn-flowchart-active' : ''}`}
                style={{ padding: '4px 8px' }}
                aria-pressed={shellFlowchartMode}
                title={
                  shellFlowchartMode
                    ? 'Traditional Flowchart ON: showing main flows between stages (click for individual connections)'
                    : 'Traditional Flowchart OFF: showing individual connections (click for main flowchart view)'
                }
                onClick={onToggleShellFlowchartMode}
              >
                <GitBranch size={13} />
                <span>Flowchart</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
