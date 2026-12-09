import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from '@xyflow/react';
import { X } from 'lucide-react';
import type { TurtleEdge } from '../lib/graph';

const PARTICLE_COUNT = 4;
const PARTICLE_DURATION_SEC = 5;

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
  const [edgePath, labelX, labelY] = getBezierPath({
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

  const strokeColor = isManual
    ? isHighlighted
      ? '#c084fc'
      : '#a855f7'
    : isHighlighted
      ? data?.edgeKind === 'utilization'
        ? data.categoryColor
        : 'var(--primary, #22c55e)'
      : data?.categoryColor || 'var(--chart-1, #38bdf8)';

  const markerEnd = isManual
    ? isHighlighted
      ? 'url(#tfArrowManualActive)'
      : 'url(#tfArrowManual)'
    : isHighlighted
      ? 'url(#tfArrowActive)'
      : 'url(#tfArrowDefault)';

  const maxLen = isManual ? 34 : 26;
  const truncatedLabel =
    data?.label && data.label.length > maxLen
      ? `${data.label.slice(0, maxLen - 2)}…`
      : data?.label || '';

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: strokeColor,
          strokeWidth: isHighlighted ? 2.5 : isManual ? 1.9 : 1.5,
          strokeDasharray: isManual ? '6 4' : undefined,
          opacity: isDimmed ? 0.14 : isHighlighted ? 0.96 : isManual ? 0.85 : 0.62,
          transition: 'stroke 0.15s ease, opacity 0.15s ease, stroke-width 0.15s ease',
        }}
      />

      {isHighlighted &&
        !isDimmed &&
        Array.from({ length: PARTICLE_COUNT }).map((_, index) => (
          <ellipse
            key={`${id}-p-${index}`}
            rx="4.8"
            ry="1.5"
            fill={
              isManual
                ? '#c084fc'
                : data?.edgeKind === 'utilization'
                  ? data.categoryColor
                  : 'url(#tfParticleGradient)'
            }
          >
            <animateMotion
              begin={`${-index * (PARTICLE_DURATION_SEC / PARTICLE_COUNT)}s`}
              dur={`${PARTICLE_DURATION_SEC}s`}
              repeatCount="indefinite"
              rotate="auto"
              path={edgePath}
              calcMode="spline"
              keySplines="0.42, 0, 0.58, 1.0"
            />
          </ellipse>
        ))}

      {truncatedLabel && !isDimmed && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan"
            title={data?.label}
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: isManual && data?.manualLinkId ? 'all' : 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: '12px',
              fontWeight: isHighlighted || isManual ? 600 : 500,
              padding: '2px 8px',
              borderRadius: '999px',
              background: isManual
                ? 'color-mix(in srgb, #a855f7 18%, var(--card, #161b24))'
                : 'var(--card, #161b24)',
              border: `1px solid ${isHighlighted || isManual ? strokeColor : 'var(--border, #2c3547)'}`,
              color: 'var(--foreground, #e6edf3)',
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)',
            }}
          >
            <span>{truncatedLabel}</span>
            {isManual && data?.manualLinkId && data?.onDeleteManualLink && (
              <button
                type="button"
                title="Remove manual relationship"
                onClick={(e) => {
                  e.stopPropagation();
                  data.onDeleteManualLink?.(data.manualLinkId!);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 16,
                  height: 16,
                  padding: 0,
                  border: 'none',
                  borderRadius: 99,
                  background: 'rgba(168, 85, 247, 0.28)',
                  color: '#f3e8ff',
                  cursor: 'pointer',
                }}
              >
                <X size={10} />
              </button>
            )}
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
        <radialGradient id="tfParticleGradient" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
          <stop offset="0%" stopColor="var(--primary, #22c55e)" stopOpacity="1" />
          <stop offset="100%" stopColor="var(--primary, #22c55e)" stopOpacity="0.25" />
        </radialGradient>
        <marker
          id="tfArrowDefault"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6.5"
          markerHeight="6.5"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--chart-1, #38bdf8)" opacity="0.72" />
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
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--primary, #22c55e)" />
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
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#a855f7" opacity="0.88" />
        </marker>
        <marker
          id="tfArrowManualActive"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#c084fc" />
        </marker>
      </defs>
    </svg>
  );
}
