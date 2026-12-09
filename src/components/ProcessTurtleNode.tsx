import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { ArrowRight, FileText, Flame, Gauge, Layers, Maximize2, Plus, Users, Wrench } from 'lucide-react';
import { inputHandleId, outputHandleId } from '../lib/graph';
import { CATEGORY_META, OUTPUT_COLOR, type ProcessNodeData } from '../types/turtle';

type ProcessTurtleNodeType = Node<ProcessNodeData, 'processTurtle'>;

export function ProcessTurtleNode({ data }: NodeProps<ProcessTurtleNodeType>) {
  const {
    process,
    catalogMap,
    showMode,
    isActiveHighlighted,
    isHighlighted,
    isDimmed,
    utilizationMode,
    matchedCount,
    heatmapEnabled,
    heatMetrics,
    connectorMode,
    connectorSource,
    onConnectorPickOutput,
    onConnectorPickInput,
    onConnectorPickNewOutput,
    onConnectorPickNewInput,
    onOpenTurtle,
    onJumpUtilization,
  } = data;

  const sizeClass =
    showMode === 'SHELL_ONLY' ? 'compact' : showMode === 'FULL_TURTLE' ? 'wide' : '';
  const stateClass = isActiveHighlighted
    ? 'active'
    : isHighlighted
      ? 'highlighted'
      : isDimmed
        ? 'dimmed'
        : '';

  const showHeat = Boolean(heatmapEnabled && heatMetrics);
  const auraPad = heatMetrics ? Math.round(10 + heatMetrics.sizeRatio * 24) : 12;
  const hasActiveWire = Boolean(connectorSource);
  const isConnectorSourceProcess = Boolean(connectorSource?.processId === process.id);
  const canPickInputHere = Boolean(connectorSource && connectorSource.processId !== process.id);

  return (
    <div
      className={`tf-node ${sizeClass} ${stateClass} ${showHeat ? 'tf-node-heat' : ''} ${isConnectorSourceProcess ? 'tf-node-connect-src' : ''} ${canPickInputHere ? 'tf-node-connect-dst' : ''}`}
      style={
        showHeat && heatMetrics
          ? {
              borderColor: isActiveHighlighted ? 'var(--primary, #22c55e)' : heatMetrics.color.hex,
              boxShadow: isActiveHighlighted
                ? `0 0 0 2.5px color-mix(in srgb, var(--primary, #22c55e) 70%, transparent), ${heatMetrics.boxShadow}`
                : heatMetrics.boxShadow,
            }
          : undefined
      }
    >
      {showHeat && heatMetrics && (
        <div
          className="tf-heat-aura"
          aria-hidden="true"
          style={{
            inset: -auraPad,
            background: `radial-gradient(ellipse at center, ${heatMetrics.color.rgba(0.32)} 0%, ${heatMetrics.color.rgba(0.12)} 48%, transparent 76%)`,
          }}
        />
      )}

      <Handle
        id="shell-in"
        type="target"
        position={Position.Left}
        className="tf-handle"
        style={{ top: 44, opacity: showMode === 'SHELL_ONLY' || utilizationMode ? 1 : 0 }}
      />
      <Handle
        id="shell-out"
        type="source"
        position={Position.Right}
        className="tf-handle tf-handle-out"
        style={{ top: 44, opacity: showMode === 'SHELL_ONLY' && !utilizationMode ? 1 : 0 }}
      />

      <div className="tf-node-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span className="tf-node-code">{process.code}</span>
          <span className="tf-node-badge">{process.systemType}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {showHeat && heatMetrics && (
            <span
              className="tf-heat-badge"
              title={`Heatmap (${heatMetrics.color.tier}): ${heatMetrics.relationships} relationships, ${heatMetrics.itemCount} total items`}
              style={{
                borderColor: heatMetrics.color.rgba(0.65),
                background: heatMetrics.color.rgba(0.16),
                color: heatMetrics.color.hex,
              }}
            >
              <Flame size={11} />
              <span>
                {heatMetrics.relationships}r · {heatMetrics.itemCount}i
              </span>
            </span>
          )}
          <button
            type="button"
            className="tf-icon-btn nodrag"
            title="Open full Turtle Diagram view"
            onClick={(e) => {
              e.stopPropagation();
              onOpenTurtle(process.id);
            }}
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>

      <div className="tf-node-title">{process.name}</div>

      <div className="tf-node-meta">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Layers size={12} />
          {process.activities.length} steps
        </span>

        {utilizationMode ? (
          <span
            style={{
              fontWeight: 600,
              color:
                (matchedCount ?? 0) > 0
                  ? 'var(--primary, #22c55e)'
                  : 'var(--muted-foreground, #8b949e)',
            }}
          >
            {(matchedCount ?? 0) > 0
              ? `${matchedCount} connection${(matchedCount ?? 0) > 1 ? 's' : ''}`
              : 'Not used'}
          </span>
        ) : (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span title="Resources" style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 99,
                  background: CATEGORY_META.resource.colorExpr,
                }}
              />
              {process.resources.length}
            </span>
            <span title="People" style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 99,
                  background: CATEGORY_META.people.colorExpr,
                }}
              />
              {process.people.length}
            </span>
            <span title="Methods" style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 99,
                  background: CATEGORY_META.method.colorExpr,
                }}
              />
              {process.methods.length}
            </span>
            <span
              title="Criteria / Measures"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 99,
                  background: CATEGORY_META.criteria.colorExpr,
                }}
              />
              {process.criteria.length}
            </span>
          </span>
        )}
      </div>

      {showMode !== 'SHELL_ONLY' && !utilizationMode && (
        <>
          <div className="tf-node-section">
            <div className="tf-node-section-title">
              <span style={{ color: CATEGORY_META.io.colorExpr }}>Inputs</span>
              <span>{process.inputs.length}</span>
            </div>
            {process.inputs.length === 0 ? (
              <div
                className="tf-io-row"
                style={{ color: 'var(--muted-foreground, #8b949e)', fontStyle: 'italic' }}
              >
                No inputs assigned
              </div>
            ) : (
              process.inputs.map((itemId) => {
                const item = catalogMap[itemId];
                if (!item) return null;
                return (
                  <div
                    key={itemId}
                    data-input-id={itemId}
                    className={`tf-io-row ${canPickInputHere ? 'connect-target nodrag' : ''}`}
                    title={
                      canPickInputHere
                        ? `Click to connect into input "${item.name}"`
                        : undefined
                    }
                    onClick={
                      canPickInputHere
                        ? (e) => {
                            e.stopPropagation();
                            onConnectorPickInput?.(process.id, itemId);
                          }
                        : undefined
                    }
                  >
                    <Handle
                      id={inputHandleId(itemId)}
                      type="target"
                      position={Position.Left}
                      className="tf-handle"
                    />
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.name}
                    </span>
                  </div>
                );
              })
            )}

            <div
              data-input-new="true"
              className={`tf-io-row tf-io-add-row nodrag ${canPickInputHere ? 'connect-target' : ''}`}
              title={
                canPickInputHere
                  ? 'Click to create a new Input here and connect'
                  : 'Drop a connector wire here to create a new Input'
              }
              onClick={(e) => {
                e.stopPropagation();
                onConnectorPickNewInput?.(process.id);
              }}
            >
              <Handle
                id="in-new"
                type="target"
                position={Position.Left}
                className="tf-handle-add"
              >
                <Plus size={9} strokeWidth={3} style={{ pointerEvents: 'none' }} />
              </Handle>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Plus size={11} />
                <span>Add / connect input</span>
              </span>
            </div>
          </div>

          <div className="tf-node-section">
            <div className="tf-node-section-title">
              <span style={{ color: OUTPUT_COLOR }}>Outputs</span>
              <span>{process.outputs.length}</span>
            </div>
            {process.outputs.length === 0 ? (
              <div
                className="tf-io-row"
                style={{ color: 'var(--muted-foreground, #8b949e)', fontStyle: 'italic' }}
              >
                No outputs assigned
              </div>
            ) : (
              process.outputs.map((itemId) => {
                const item = catalogMap[itemId];
                if (!item) return null;
                const isSelectedSource = Boolean(
                  connectorSource?.processId === process.id &&
                    connectorSource?.outputId === itemId,
                );
                const canPickOutputHere = Boolean(connectorMode || !hasActiveWire);

                return (
                  <div
                    key={itemId}
                    className={`tf-io-row ${connectorMode ? 'connect-source nodrag' : ''} ${isSelectedSource ? 'connect-selected' : ''}`}
                    title={
                      connectorMode
                        ? `Click to run connector from "${item.name}"`
                        : 'Drag green handle (or turn on Connect) to run connector to another process'
                    }
                    onClick={
                      connectorMode && canPickOutputHere
                        ? (e) => {
                            e.stopPropagation();
                            onConnectorPickOutput?.(process.id, itemId);
                          }
                        : undefined
                    }
                  >
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.name}
                    </span>
                    <ArrowRight size={12} style={{ color: OUTPUT_COLOR, flexShrink: 0 }} />
                    <Handle
                      id={outputHandleId(itemId)}
                      type="source"
                      position={Position.Right}
                      className="tf-handle tf-handle-out"
                    />
                  </div>
                );
              })
            )}

            <div
              className={`tf-io-row tf-io-add-row tf-io-add-out nodrag connect-source ${Boolean(connectorSource?.processId === process.id && connectorSource?.createNewOutput) ? 'connect-selected' : ''}`}
              title="Click or drag + handle to run a connector to the target process, then name the Output & Input"
              onClick={(e) => {
                e.stopPropagation();
                onConnectorPickNewOutput?.(process.id);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Plus size={11} />
                <span>Add / connect output</span>
              </span>
              <Handle
                id="out-new"
                type="source"
                position={Position.Right}
                className="tf-handle-add tf-handle-add-out"
              >
                <Plus size={9} strokeWidth={3} style={{ pointerEvents: 'none' }} />
              </Handle>
            </div>
          </div>
        </>
      )}

      {showMode === 'FULL_TURTLE' && !utilizationMode && (
        <div className="tf-leg-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 12,
                fontWeight: 600,
                color: CATEGORY_META.resource.colorExpr,
              }}
            >
              <Wrench size={12} /> With What
            </div>
            {process.resources.slice(0, 3).map((itemId) => (
              <button
                key={itemId}
                type="button"
                className="tf-leg-pill nodrag"
                title="Inspect utilization"
                onClick={(e) => {
                  e.stopPropagation();
                  onJumpUtilization(itemId);
                }}
              >
                {catalogMap[itemId]?.name}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 12,
                fontWeight: 600,
                color: CATEGORY_META.people.colorExpr,
              }}
            >
              <Users size={12} /> Who
            </div>
            {process.people.slice(0, 3).map((itemId) => (
              <button
                key={itemId}
                type="button"
                className="tf-leg-pill nodrag"
                title="Inspect utilization"
                onClick={(e) => {
                  e.stopPropagation();
                  onJumpUtilization(itemId);
                }}
              >
                {catalogMap[itemId]?.name}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 12,
                fontWeight: 600,
                color: CATEGORY_META.method.colorExpr,
              }}
            >
              <FileText size={12} /> How
            </div>
            {process.methods.slice(0, 3).map((itemId) => (
              <button
                key={itemId}
                type="button"
                className="tf-leg-pill nodrag"
                title="Inspect utilization"
                onClick={(e) => {
                  e.stopPropagation();
                  onJumpUtilization(itemId);
                }}
              >
                {catalogMap[itemId]?.name}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 12,
                fontWeight: 600,
                color: CATEGORY_META.criteria.colorExpr,
              }}
            >
              <Gauge size={12} /> Criteria
            </div>
            {process.criteria.slice(0, 3).map((itemId) => (
              <button
                key={itemId}
                type="button"
                className="tf-leg-pill nodrag"
                title="Inspect utilization"
                onClick={(e) => {
                  e.stopPropagation();
                  onJumpUtilization(itemId);
                }}
              >
                {catalogMap[itemId]?.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
