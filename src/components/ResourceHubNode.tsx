import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { CATEGORY_META, type ResourceHubNodeData } from '../types/turtle';

type ResourceHubNodeType = Node<ResourceHubNodeData, 'resourceHub'>;

export function ResourceHubNode({ data }: NodeProps<ResourceHubNodeType>) {
  const meta = CATEGORY_META[data.item.category];
  const pct = data.totalProcesses > 0 ? Math.round((data.usedCount / data.totalProcesses) * 100) : 0;

  return (
    <div
      className={`tf-hub-node ${data.isDimmed ? 'dimmed' : ''}`}
      style={{ borderColor: data.isActiveHighlighted ? meta.colorExpr : undefined }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 5,
          borderRadius: '9px 0 0 9px',
          background: meta.colorExpr,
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
          <span style={{ fontSize: 12, fontWeight: 600, color: meta.colorExpr }}>
            {meta.shortLabel}
          </span>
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
          <div style={{ width: `${pct}%`, height: '100%', background: meta.colorExpr }} />
        </div>
      </div>

      <Handle
        id="hub-out"
        type="source"
        position={Position.Right}
        className="tf-handle"
        style={{ background: meta.colorExpr, top: '50%' }}
      />
    </div>
  );
}
