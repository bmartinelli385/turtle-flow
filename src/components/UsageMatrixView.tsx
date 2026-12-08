import { Check } from 'lucide-react';
import { getCatalogUsage } from '../lib/graph';
import {
  CATEGORY_META,
  OUTPUT_COLOR,
  nonIoCategoryToField,
  type ProcessSystem,
  type UtilCategoryFilter,
} from '../types/turtle';

interface UsageMatrixViewProps {
  system: ProcessSystem;
  categoryFilter: UtilCategoryFilter;
  searchQuery: string;
  onToggleAssignment: (processId: string, itemId: string) => void;
  onOpenTurtle: (processId: string) => void;
}

export function UsageMatrixView({
  system,
  categoryFilter,
  searchQuery,
  onToggleAssignment,
  onOpenTurtle,
}: UsageMatrixViewProps) {
  const query = searchQuery.trim().toLowerCase();
  const rows = system.catalog
    .filter((item) => categoryFilter === 'all' || item.category === categoryFilter)
    .filter(
      (item) =>
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.detail.toLowerCase().includes(query),
    )
    .sort(
      (a, b) =>
        a.category.localeCompare(b.category) ||
        getCatalogUsage(system, b.id).total - getCatalogUsage(system, a.id).total,
    );

  const totalProcessDenom = Math.max(1, system.processes.length);

  return (
    <div className="tf-matrix-wrap">
      <div style={{ marginBottom: 10, fontSize: 12, color: 'var(--muted-foreground, #8b949e)' }}>
        Click any matrix cell to assign or unassign People, Resources, Methods, Criteria, or cycle
        Input / Output links directly across processes.
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="tf-table">
          <thead>
            <tr>
              <th style={{ textAlign: 'left', minWidth: 230 }}>Catalog Item</th>
              <th style={{ textAlign: 'left', minWidth: 110 }}>Utilization</th>
              {system.processes.map((proc) => (
                <th key={proc.id} style={{ textAlign: 'center', minWidth: 94 }}>
                  <button
                    type="button"
                    onClick={() => onOpenTurtle(proc.id)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      color: 'inherit',
                    }}
                    title={`Open Turtle Diagram: ${proc.name}`}
                  >
                    <div className="tf-node-code">{proc.code}</div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 400,
                        color: 'var(--muted-foreground, #8b949e)',
                        maxWidth: 92,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {proc.name}
                    </div>
                  </button>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {rows.map((item) => {
              const meta = CATEGORY_META[item.category];
              const usage = getCatalogUsage(system, item.id);
              const pct = Math.round((usage.total / totalProcessDenom) * 100);

              return (
                <tr key={item.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 99,
                          background: meta.colorExpr,
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, color: 'var(--foreground, #e6edf3)' }}>
                          {item.name}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--muted-foreground, #8b949e)' }}>
                          {meta.shortLabel}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        style={{
                          fontFamily: 'ui-monospace, monospace',
                          fontWeight: 700,
                          minWidth: 36,
                        }}
                      >
                        {pct}%
                      </span>
                      <div
                        style={{
                          width: 52,
                          height: 5,
                          borderRadius: 99,
                          background: 'var(--content, #0f131b)',
                          overflow: 'hidden',
                        }}
                      >
                        <div style={{ width: `${pct}%`, height: '100%', background: meta.colorExpr }} />
                      </div>
                    </div>
                  </td>

                  {system.processes.map((proc) => {
                    if (item.category === 'io') {
                      const isIn = proc.inputs.includes(item.id);
                      const isOut = proc.outputs.includes(item.id);
                      const label = isIn && isOut ? 'I/O' : isOut ? 'OUT' : isIn ? 'IN' : '·';
                      const color = isOut ? OUTPUT_COLOR : CATEGORY_META.io.colorExpr;

                      return (
                        <td key={proc.id} style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => onToggleAssignment(proc.id, item.id)}
                            className="tf-btn"
                            style={{
                              minWidth: 46,
                              justifyContent: 'center',
                              padding: '4px 6px',
                              fontFamily: 'ui-monospace, monospace',
                              background:
                                isIn || isOut
                                  ? `color-mix(in srgb, ${color} 18%, transparent)`
                                  : 'transparent',
                              borderColor: isIn || isOut ? color : 'transparent',
                              color:
                                isIn || isOut ? color : 'var(--muted-foreground, #8b949e)',
                            }}
                          >
                            {label}
                          </button>
                        </td>
                      );
                    }

                    const field = nonIoCategoryToField(item.category);
                    const assigned = proc[field].includes(item.id);

                    return (
                      <td key={proc.id} style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => onToggleAssignment(proc.id, item.id)}
                          className="tf-btn"
                          style={{
                            minWidth: 36,
                            justifyContent: 'center',
                            padding: '4px 6px',
                            background: assigned
                              ? `color-mix(in srgb, ${meta.colorExpr} 18%, transparent)`
                              : 'transparent',
                            borderColor: assigned ? meta.colorExpr : 'transparent',
                            color: assigned ? meta.colorExpr : 'var(--muted-foreground, #8b949e)',
                          }}
                        >
                          {assigned ? <Check size={14} /> : '·'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
