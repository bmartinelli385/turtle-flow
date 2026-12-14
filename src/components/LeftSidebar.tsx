import { Eye, EyeOff, Flame, Network, Search, Trash2 } from 'lucide-react';
import { analyzeSystem, getCatalogUsage } from '../lib/graph';
import { computeSystemHeatmap } from '../lib/heatmap';
import {
  CATEGORY_META,
  type ProcessSystem,
  type UtilCategoryFilter,
  type UtilSortMode,
  type WorkspaceMode,
} from '../types/turtle';

const UTIL_CATEGORY_TABS: readonly { key: UtilCategoryFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'people', label: 'People' },
  { key: 'resource', label: 'Resources' },
  { key: 'method', label: 'Methods' },
  { key: 'criteria', label: 'Criteria' },
  { key: 'io', label: 'I/O' },
];

interface LeftSidebarProps {
  open: boolean;
  mode: WorkspaceMode;
  system: ProcessSystem;
  heatmapEnabled: boolean;
  selectedProcessId: string | null;
  processSearch: string;
  onProcessSearchChange: (value: string) => void;
  onSelectProcess: (processId: string) => void;
  onToggleProcessHidden: (processId: string) => void;
  onDeleteProcess: (processId: string) => void;
  onRenameSystem: () => void;
  utilCategory: UtilCategoryFilter;
  onUtilCategoryChange: (category: UtilCategoryFilter) => void;
  utilSearch: string;
  onUtilSearchChange: (value: string) => void;
  utilSort: UtilSortMode;
  onUtilSortChange: (sort: UtilSortMode) => void;
  utilSelectedIds: string[];
  onSelectUtilItem: (itemId: string, multiSelect: boolean) => void;
  onClearUtilSelection: () => void;
  utilShowAllCategory: boolean;
  onToggleUtilShowAllCategory: () => void;
}

export function LeftSidebar({
  open,
  mode,
  system,
  heatmapEnabled,
  selectedProcessId,
  processSearch,
  onProcessSearchChange,
  onSelectProcess,
  onToggleProcessHidden,
  onDeleteProcess,
  onRenameSystem,
  utilCategory,
  onUtilCategoryChange,
  utilSearch,
  onUtilSearchChange,
  utilSort,
  onUtilSortChange,
  utilSelectedIds,
  onSelectUtilItem,
  onClearUtilSelection,
  utilShowAllCategory,
  onToggleUtilShowAllCategory,
}: LeftSidebarProps) {
  if (!open) return null;

  const systemHeatmap = heatmapEnabled ? computeSystemHeatmap(system) : null;

  if (mode === 'flow') {
    const { links } = analyzeSystem(system);
    const query = processSearch.trim().toLowerCase();
    const filteredProcesses = system.processes.filter(
      (proc) =>
        !query ||
        proc.name.toLowerCase().includes(query) ||
        proc.code.toLowerCase().includes(query) ||
        proc.systemType.toLowerCase().includes(query),
    );

    return (
      <aside className="tf-leftpane" aria-label="Processes sidebar">
        <div className="tf-leftpane-head">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--muted-foreground, #8b949e)',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              Processes ({system.processes.length})
            </span>
            <span
              style={{
                fontFamily: 'ui-monospace, monospace',
                fontSize: 12,
                color: 'var(--muted-foreground, #8b949e)',
              }}
            >
              {links.length} links
            </span>
          </div>

          <div style={{ position: 'relative' }}>
            <Search
              size={13}
              style={{
                position: 'absolute',
                left: 9,
                top: 9,
                color: 'var(--muted-foreground, #8b949e)',
                pointerEvents: 'none',
              }}
            />
            <input
              type="text"
              value={processSearch}
              onChange={(e) => onProcessSearchChange(e.target.value)}
              placeholder="Filter processes..."
              className="tf-input"
              style={{ paddingLeft: 28 }}
            />
          </div>
        </div>

        <div className="tf-leftpane-list">
          {filteredProcesses.map((proc) => {
            const isSelected = proc.id === selectedProcessId;
            const incomingCount = links.filter((l) => l.targetProcessId === proc.id).length;
            const outgoingCount = links.filter((l) => l.sourceProcessId === proc.id).length;
            const heat = systemHeatmap?.byProcessId[proc.id];

            return (
              <div
                key={proc.id}
                className={`tf-list-card ${isSelected ? 'selected' : ''}`}
                style={{
                  opacity: proc.hidden ? 0.5 : 1,
                  ...(heatmapEnabled && heat
                    ? {
                        borderColor: isSelected ? heat.color.hex : heat.color.rgba(0.45),
                        boxShadow: `0 0 ${Math.round(8 + heat.sizeRatio * 10)}px ${heat.color.rgba(0.24)}`,
                      }
                    : {}),
                }}
                onClick={() => onSelectProcess(proc.id)}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    marginBottom: 4,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <span className="tf-node-code">{proc.code}</span>
                    <span className="tf-node-badge">{proc.systemType}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    {heatmapEnabled && heat && (
                      <span
                        className="tf-heat-badge"
                        title={`Heatmap (${heat.color.tier}): ${heat.relationships} relationships, ${heat.itemCount} items`}
                        style={{
                          borderColor: heat.color.rgba(0.65),
                          background: heat.color.rgba(0.16),
                          color: heat.color.hex,
                        }}
                      >
                        <Flame size={10} />
                        <span>{heat.relationships}</span>
                      </span>
                    )}
                    <button
                      type="button"
                      className="tf-icon-btn"
                      title={proc.hidden ? 'Show on canvas' : 'Hide from canvas'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleProcessHidden(proc.id);
                      }}
                    >
                      {proc.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                    <button
                      type="button"
                      className="tf-icon-btn tf-icon-btn-danger"
                      title={`Delete ${proc.code} — ${proc.name}`}
                      aria-label={`Delete ${proc.code}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteProcess(proc.id);
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    lineHeight: 1.35,
                    color: 'var(--foreground, #e6edf3)',
                  }}
                >
                  {proc.name}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: 6,
                    fontSize: 12,
                    color: 'var(--muted-foreground, #8b949e)',
                  }}
                >
                  <span>
                    {proc.inputs.length} in · {proc.outputs.length} out
                  </span>
                  <span style={{ fontFamily: 'ui-monospace, monospace' }}>
                    ←{incomingCount} · {outgoingCount}→
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="tf-leftpane-foot">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
            <span>Active System</span>
            <button
              type="button"
              onClick={onRenameSystem}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--link, #38bdf8)',
                cursor: 'pointer',
                fontSize: 12,
                padding: 0,
              }}
            >
              Rename
            </button>
          </div>
          <div
            style={{
              color: 'var(--foreground, #e6edf3)',
              fontWeight: 600,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {system.systemName}
          </div>
        </div>
      </aside>
    );
  }

  const query = utilSearch.trim().toLowerCase();
  const totalProcessDenom = Math.max(1, system.processes.length);
  const items = system.catalog
    .filter((item) => utilCategory === 'all' || item.category === utilCategory)
    .filter(
      (item) =>
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.detail.toLowerCase().includes(query),
    )
    .map((item) => ({ item, usage: getCatalogUsage(system, item.id) }))
    .sort((a, b) => {
      if (utilSort === 'most_used') {
        return b.usage.total - a.usage.total || a.item.name.localeCompare(b.item.name);
      }
      if (utilSort === 'least_used') {
        return a.usage.total - b.usage.total || a.item.name.localeCompare(b.item.name);
      }
      return a.item.name.localeCompare(b.item.name);
    });

  return (
    <aside className="tf-leftpane" aria-label="Utilization index sidebar">
      <div className="tf-leftpane-head">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--muted-foreground, #8b949e)',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
            }}
          >
            Utilization Index
          </span>
          {utilSelectedIds.length > 1 ? (
            <button
              type="button"
              onClick={onClearUtilSelection}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--link, #38bdf8)',
                cursor: 'pointer',
                fontSize: 12,
              }}
            >
              Clear ({utilSelectedIds.length})
            </button>
          ) : (
            <span
              style={{
                fontFamily: 'ui-monospace, monospace',
                fontSize: 12,
                color: 'var(--muted-foreground, #8b949e)',
              }}
            >
              {items.length} items
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {UTIL_CATEGORY_TABS.map((tab) => {
            const active = utilCategory === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onUtilCategoryChange(tab.key)}
                className={`tf-btn ${active ? 'tf-btn-primary' : ''}`}
                style={{ padding: '4px 8px' }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="text"
            value={utilSearch}
            onChange={(e) => onUtilSearchChange(e.target.value)}
            placeholder="Search people, tools..."
            className="tf-input"
          />
          <select
            aria-label="Sort utilization items"
            value={utilSort}
            onChange={(e) => onUtilSortChange(e.target.value as UtilSortMode)}
            className="tf-input"
            style={{ width: 'auto', flexShrink: 0 }}
          >
            <option value="most_used">Most</option>
            <option value="least_used">Least</option>
            <option value="alpha">A–Z</option>
          </select>
        </div>

        <button
          type="button"
          onClick={onToggleUtilShowAllCategory}
          className={`tf-btn ${utilShowAllCategory ? 'tf-btn-primary' : ''}`}
          style={{ justifyContent: 'center' }}
        >
          <Network size={13} />
          <span>{utilShowAllCategory ? 'Showing Full Category Web' : 'Show Full Category Web'}</span>
        </button>
      </div>

      <div className="tf-leftpane-list">
        {items.map(({ item, usage }) => {
          const meta = CATEGORY_META[item.category];
          const isSelected = !utilShowAllCategory && utilSelectedIds.includes(item.id);
          const pct = Math.round((usage.total / totalProcessDenom) * 100);
          const heat = systemHeatmap?.byCatalogItemId[item.id];
          const barColor = heatmapEnabled && heat ? heat.color.hex : meta.colorExpr;

          return (
            <div
              key={item.id}
              className={`tf-list-card ${isSelected ? 'selected' : ''}`}
              style={
                heatmapEnabled && heat
                  ? {
                      borderColor: isSelected ? heat.color.hex : heat.color.rgba(0.45),
                      boxShadow: `0 0 ${Math.round(6 + heat.sizeRatio * 10)}px ${heat.color.rgba(0.22)}`,
                    }
                  : undefined
              }
              onClick={(e) => onSelectUtilItem(item.id, e.metaKey || e.ctrlKey || e.shiftKey)}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, minWidth: 0 }}>
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => {}}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectUtilItem(item.id, true);
                    }}
                    aria-label={`Select ${item.name}`}
                    style={{ marginTop: 2, accentColor: 'var(--primary, #22c55e)' }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--foreground, #e6edf3)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.name}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                        marginTop: 2,
                        fontSize: 12,
                        color: 'var(--muted-foreground, #8b949e)',
                      }}
                    >
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: 99,
                          background: barColor,
                        }}
                      />
                      <span>{meta.shortLabel}</span>
                    </div>
                  </div>
                </div>

                <span
                  style={{
                    fontFamily: 'ui-monospace, monospace',
                    fontSize: 12,
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 5,
                    background: 'var(--secondary, #1f2735)',
                    color:
                      heatmapEnabled && heat
                        ? heat.color.hex
                        : usage.total === 0
                          ? 'var(--warning, #fbbf24)'
                          : 'var(--foreground, #e6edf3)',
                    flexShrink: 0,
                  }}
                >
                  {usage.total}/{system.processes.length}
                </span>
              </div>

              <div
                style={{
                  marginTop: 7,
                  height: 4,
                  borderRadius: 99,
                  background: 'var(--content, #0f131b)',
                  overflow: 'hidden',
                }}
              >
                <div style={{ width: `${pct}%`, height: '100%', background: barColor }} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="tf-leftpane-foot">
        Check multiple items to inspect cross-process bottlenecks &amp; overlap.
      </div>
    </aside>
  );
}
