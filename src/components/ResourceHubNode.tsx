import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Flame } from 'lucide-react';
import { CATEGORY_META, type ResourceHubNodeData } from '../types/turtle';

type ResourceHubNodeType = Node<ResourceHubNodeData, 'resourceHub'>;

export function ResourceHubNode({ data }: NodeProps<ResourceHubNodeType>) {
  const meta = CATEGORY_META[data.item.category];
  const pct = data.totalProcesses > 0 ? Math.round((data.usedCount / data.totalProcesses) * 100) : 0;
  const showHeat = Boolean(data.heatmapEnabled && data.heatMetrics);
  const heat = data.heatMetrics;
  const accentColor = showHeat && heat ? heat.color.hex : meta.colorExpr;
  const auraPad = heat ? Math.round(10 + heat.sizeRatio * 22) : 12;

  return (
    <div
      className={`tf-hub-node ${data.isDimmed ? 'dimmed' : ''} ${showHeat ? 'tf-node-heat' : ''}`}
      style={
        showHeat && heat
          ? {
              borderColor: heat.color.hex,
              boxShadow: heat.boxShadow,
            }
          : { borderColor: data.isActiveHighlighted ? meta.colorExpr : undefined }
      }
    >
      {showHeat && heat && (
        <div
          className="tf-heat-aura"
          aria-hidden="true"
          style={{
            inset: -auraPad,
            background: `radial-gradient(ellipse at center, ${heat.color.rgba(0.32)} 0%, ${heat.color.rgba(0.12)} 48%, transparent 76%)`,
          }}
        />
      )}

      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 5,
          borderRadius: '9px 0 0 9px',
          background: accentColor,
        }}
      />

      <div style={{ paddingLeft: 6, display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 600, color: accentColor }}>
            {meta.shortLabel}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {showHeat && heat && (
              <span
                className="tf-heat-badge"
                title={`Heatmap (${heat.color.tier}): ${heat.relationships} relationships, ${heat.itemCount} item footprint`}
                style={{
                  borderColor: heat.color.rgba(0.65),
                  background: heat.color.rgba(0.16),
                  color: heat.color.hex,
                }}
              >
                <Flame size={10} />
                <span>
                  {heat.relationships}r · {heat.itemCount}i
                </span>
              </span>
            )}
            <span
              style={{
                fontFamily: 'ui-monospace, monospace',
                fontSize: 12,
                fontWeight: 700,
                padding: '1px 6px',
                borderRadius: 5,
                background: 'var(--secondary, #1f2735)',
              }}
            >
              {data.usedCount}/{data.totalProcesses} ({pct}%)
            </span>
          </div>
        </div>

        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--foreground, #e6edf3)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
          title={data.item.name}
        >
          {data.item.name}
        </div>

        <div
          style={{
            height: 5,
            borderRadius: 99,
            background: 'var(--content, #0f131b)',
            overflow: 'hidden',
          }}
        >
          <div style={{ width: `${pct}%`, height: '100%', background: accentColor }} />
        </div>
      </div>

      <Handle
        id="hub-out"
        type="source"
        position={Position.Right}
        className="tf-handle"
        style={{ background: accentColor, top: '50%' }}
      />
    </div>
  );
}
