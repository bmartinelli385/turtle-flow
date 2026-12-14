import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';
import { X } from 'lucide-react';
import type { TurtleEdge } from '../lib/graph';

const PARTICLE_COUNT = 4;
const PARTICLE_DURATION_SEC = 4.2;

export function AnimatedFlowEdge({
  id,
  sourceX,
  sourceY,
  sourcePosition,
  targetX,
  targetY,
  targetPosition,
  data,
}: EdgeProps<TurtleEdge>) {
  const isFlowchart = Boolean(data?.isFlowchartEdge);
  const [edgePath, labelX, labelY] = isFlowchart
    ? getSmoothStepPath({
        sourceX,
        sourceY,
        sourcePosition,
        targetX,
        targetY,
        targetPosition,
        borderRadius: 14,
      })
    : getBezierPath({
        sourceX,
        sourceY,
        sourcePosition,
        targetX,
        targetY,
        targetPosition,
      });

  const isHighlighted = Boolean(data?.isHighlighted);
  const isDimmed = Boolean(data?.isDimmed);
  const isManual = data?.edgeKind === 'manual_io_flow';
  const isUtilization = data?.edgeKind === 'utilization';
  const isCustomStepFlow = Boolean(data?.stepFlowLinkId);
  const isAutoStepFlow = Boolean(data?.autoStepEdgeKey);
  const branchType = data?.branchType ?? 'default';

  const branchColor =
    branchType === 'yes'
      ? '#22c55e'
      : branchType === 'no'
        ? '#f87171'
        : branchType === 'rework'
          ? '#f59e0b'
          : data?.categoryColor || '#38bdf8';

  const strokeColor = isCustomStepFlow
    ? branchColor
    : isHighlighted
      ? isUtilization
        ? data?.categoryColor || 'var(--primary, #22c55e)'
        : '#22c55e'
      : isManual
        ? '#3b82f6'
        : data?.categoryColor || '#38bdf8';

  const markerEnd = isCustomStepFlow
    ? branchType === 'yes'
      ? 'url(#tfArrowYes)'
      : branchType === 'no'
        ? 'url(#tfArrowNo)'
        : branchType === 'rework'
          ? 'url(#tfArrowRework)'
          : isHighlighted
            ? 'url(#tfArrowActive)'
            : 'url(#tfArrowDefault)'
    : isHighlighted
      ? 'url(#tfArrowActive)'
      : isManual
        ? 'url(#tfArrowManual)'
        : 'url(#tfArrowDefault)';

  const maxLen = isManual ? 34 : 26;
  const truncatedLabel =
    data?.label && data.label.length > maxLen
      ? `${data.label.slice(0, maxLen - 2)}…`
      : data?.label || '';

  const canDeleteManual = Boolean(isManual && data?.manualLinkId && data?.onDeleteManualLink);
  const canDeleteAuto = Boolean(
    !isManual &&
      !isUtilization &&
      !isFlowchart &&
      data?.autoLinkItemId &&
      data?.sourceProcessId &&
      data?.targetProcessId &&
      data?.onRequestDeleteAutoLink,
  );
  const canDeleteStepFlow = Boolean(isCustomStepFlow && data?.stepFlowLinkId && data?.onDeleteStepFlowLink);
  const canSuppressAutoStep = Boolean(
    isAutoStepFlow && data?.autoStepEdgeKey && data?.onSuppressAutoStepEdge && isHighlighted,
  );

  const isDashedAnimated = isManual || (isCustomStepFlow && branchType === 'rework');

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        interactionWidth={18}
        className={isDashedAnimated ? 'tf-edge-dashed-moving' : undefined}
        style={{
          stroke: strokeColor,
          strokeWidth: isHighlighted
            ? isFlowchart
              ? 3.4
              : 3.1
            : isCustomStepFlow
              ? 2.6
              : isFlowchart
                ? 2.4
                : isManual
                  ? 2.1
                  : 1.7,
          strokeDasharray: isDashedAnimated ? '7 5' : undefined,
          opacity: isDimmed
            ? 0.14
            : isHighlighted
              ? 1
              : isCustomStepFlow
                ? 0.95
                : isManual
                  ? 0.92
                  : isFlowchart
                    ? 0.85
                    : 0.72,
          filter:
            isHighlighted && !isDimmed
              ? `drop-shadow(0 0 5px ${
                  isCustomStepFlow
                    ? `color-mix(in srgb, ${branchColor} 75%, transparent)`
                    : isUtilization
                      ? 'rgba(56, 189, 248, 0.65)'
                      : 'rgba(34, 197, 94, 0.75)'
                })`
              : undefined,
          transition: 'stroke 0.15s ease, opacity 0.15s ease, stroke-width 0.15s ease',
        }}
      />

      {data?.flowchartTooltip && <title>{data.flowchartTooltip}</title>}

      {isHighlighted &&
        !isDimmed &&
        Array.from({ length: PARTICLE_COUNT }).map((_, index) => (
          <circle
            key={`${id}-p-${index}`}
            r={isFlowchart ? 3.8 : 3.4}
            fill={isCustomStepFlow ? branchColor : isUtilization ? data?.categoryColor || '#4ade80' : '#86efac'}
            stroke={isUtilization ? 'none' : isCustomStepFlow ? '#0f131b' : '#22c55e'}
            strokeWidth={1.1}
            style={{ pointerEvents: 'none' }}
          >
            <animateMotion
              begin={`${-index * (PARTICLE_DURATION_SEC / PARTICLE_COUNT)}s`}
              dur={`${PARTICLE_DURATION_SEC}s`}
              repeatCount="indefinite"
              rotate="auto"
              path={edgePath}
            />
          </circle>
        ))}

      {/* Standard Process Flow / Cross-Stage Handoff pill */}
      {truncatedLabel && !isDimmed && !isFlowchart && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan tf-edge-pill"
            title={data?.label}
            onMouseEnter={() => data?.onHoverEdge?.(id)}
            onMouseLeave={() => data?.onHoverEdge?.(null)}
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: '12px',
              fontWeight: isHighlighted || isManual ? 600 : 500,
              padding: '2px 8px',
              borderRadius: '999px',
              background: isHighlighted
                ? 'color-mix(in srgb, #22c55e 18%, var(--card, #161b24))'
                : isManual
                  ? 'color-mix(in srgb, #3b82f6 18%, var(--card, #161b24))'
                  : 'var(--card, #161b24)',
              border: `1px solid ${isHighlighted || isManual ? strokeColor : 'var(--border, #2c3547)'}`,
              color: 'var(--foreground, #e6edf3)',
              whiteSpace: 'nowrap',
              boxShadow: isHighlighted
                ? '0 0 12px rgba(34, 197, 94, 0.35), 0 2px 8px rgba(0, 0, 0, 0.3)'
                : '0 2px 8px rgba(0, 0, 0, 0.25)',
              cursor: 'default',
            }}
          >
            <span>{truncatedLabel}</span>
            {canDeleteManual && (
              <button
                type="button"
                className="tf-edge-del-btn tf-edge-del-manual"
                title="Remove manual relationship"
                aria-label={`Remove manual link ${data?.label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  data?.onDeleteManualLink?.(data.manualLinkId!);
                }}
              >
                <X size={10} />
              </button>
            )}
            {canDeleteAuto && (
              <button
                type="button"
                className="tf-edge-del-btn tf-edge-del-auto"
                title="Remove auto-linked connection (confirmation required)"
                aria-label={`Remove auto-linked connection ${data?.label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  data?.onRequestDeleteAutoLink?.({
                    sourceProcessId: data.sourceProcessId!,
                    targetProcessId: data.targetProcessId!,
                    itemId: data.autoLinkItemId!,
                    itemName: data.label,
                  });
                }}
              >
                <X size={10} />
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      )}

      {/* Custom Step-to-Step Flow / Decision Branch Pill */}
      {isCustomStepFlow && !isDimmed && (truncatedLabel || isHighlighted) && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan tf-edge-pill tf-gf-branch-pill"
            onMouseEnter={() => data?.onHoverEdge?.(id)}
            onMouseLeave={() => data?.onHoverEdge?.(null)}
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: '11px',
              fontWeight: 700,
              padding: '2px 7px',
              borderRadius: '999px',
              background: `color-mix(in srgb, ${branchColor} 18%, var(--card, #161b24))`,
              border: `1px solid color-mix(in srgb, ${branchColor} 72%, var(--border, #2c3547))`,
              color: '#f8fafc',
              whiteSpace: 'nowrap',
              boxShadow: isHighlighted
                ? `0 0 12px color-mix(in srgb, ${branchColor} 45%, transparent), 0 2px 8px rgba(0, 0, 0, 0.35)`
                : '0 2px 8px rgba(0, 0, 0, 0.3)',
            }}
          >
            <button
              type="button"
              className="tf-gf-branch-cycle-btn"
              title="Click to cycle branch type (Yes / No / Rework / Flow)"
              onClick={(e) => {
                e.stopPropagation();
                if (data?.stepFlowLinkId) {
                  data.onCycleStepFlowBranch?.(data.stepFlowLinkId);
                }
              }}
            >
              {truncatedLabel || 'Flow'}
            </button>
            {canDeleteStepFlow && (
              <button
                type="button"
                className="tf-edge-del-btn tf-edge-del-branch"
                title="Remove flow arrow"
                aria-label={`Remove flow arrow ${truncatedLabel || ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  data?.onDeleteStepFlowLink?.(data.stepFlowLinkId!);
                }}
              >
                <X size={10} />
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      )}

      {/* Hover delete button for auto-generated intra-stage sequential arrows */}
      {canSuppressAutoStep && !isDimmed && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan"
            onMouseEnter={() => data?.onHoverEdge?.(id)}
            onMouseLeave={() => data?.onHoverEdge?.(null)}
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
          >
            <button
              type="button"
              className="tf-edge-del-btn tf-edge-del-auto"
              style={{
                width: 18,
                height: 18,
                background: 'var(--card, #161b24)',
                border: '1px solid var(--border, #2c3547)',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.4)',
              }}
              title="Remove sequential arrow (to rewire custom decision flow)"
              aria-label="Remove sequential step arrow"
              onClick={(e) => {
                e.stopPropagation();
                data?.onSuppressAutoStepEdge?.(data.autoStepEdgeKey!);
              }}
            >
              <X size={10} />
            </button>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export function FlowSvgDefs() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      style={{ position: 'absolute', width: 0, height: 0, pointerEvents: 'none' }}
    >
      <defs>
        <marker
          id="tfArrowDefault"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6.5"
          markerHeight="6.5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#38bdf8" opacity="0.88" />
        </marker>
        <marker
          id="tfArrowActive"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#22c55e" />
        </marker>
        <marker
          id="tfArrowManual"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6.5"
          markerHeight="6.5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#3b82f6" opacity="0.95" />
        </marker>
        <marker
          id="tfArrowYes"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#22c55e" />
        </marker>
        <marker
          id="tfArrowNo"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#f87171" />
        </marker>
        <marker
          id="tfArrowRework"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#f59e0b" />
        </marker>
      </defs>
    </svg>
  );
}
