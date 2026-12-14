import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Cable,
  Flame,
  Network,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { analyzeSystem, getCatalogUsage } from '../lib/graph';
import { computeSystemHeatmap, computeTurtleBoxHeatmaps } from '../lib/heatmap';
import {
  CATEGORY_META,
  OUTPUT_COLOR,
  SYSTEM_TYPES,
  fieldToCategory,
  type ProcessStep,
  type ProcessSystem,
  type TurtleLegField,
} from '../types/turtle';
import { GrowingMenuCombo } from './GrowingMenuCombo';
import { HeatmapLegend } from './HeatmapLegend';

interface FullTurtleViewProps {
  system: ProcessSystem;
  process: ProcessStep | null;
  heatmapEnabled: boolean;
  onBackToCanvas: () => void;
  onSelectProcess: (processId: string) => void;
  onUpdateField: <K extends keyof ProcessStep>(
    processId: string,
    field: K,
    value: ProcessStep[K],
  ) => void;
  onAddOrLinkItem: (
    processId: string,
    field: TurtleLegField,
    name: string,
    existingItemId?: string,
  ) => void;
  onRemoveItem: (processId: string, field: TurtleLegField, itemId: string) => void;
  onDeleteProcess: (processId: string) => void;
  onNewLinkedProcess: (outputItemId: string) => void;
  onConnectOutput: (sourceProcessId: string, outputItemId: string) => void;
  onDeleteManualLink: (manualLinkId: string) => void;
  onJumpUtilization: (itemId: string) => void;
}

export function FullTurtleView({
  system,
  process,
  heatmapEnabled,
  onBackToCanvas,
  onSelectProcess,
  onUpdateField,
  onAddOrLinkItem,
  onRemoveItem,
  onDeleteProcess,
  onNewLinkedProcess,
  onConnectOutput,
  onDeleteManualLink,
  onJumpUtilization,
}: FullTurtleViewProps) {
  const [newActivity, setNewActivity] = useState('');

  if (!process) {
    return (
      <div
        className="tf-turtle-scroll"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <div className="tf-card" style={{ maxWidth: 420, textAlign: 'center' }}>
          <div style={{ fontWeight: 700 }}>No process selected</div>
          <p style={{ fontSize: 12, color: 'var(--muted-foreground, #8b949e)', margin: 0 }}>
            Select a process from the sidebar or create a new process step.
          </p>
        </div>
      </div>
    );
  }

  const { catalogMap, producersByItem, consumersByItem, links } = analyzeSystem(system);
  const manualLinks = links.filter((link) => link.manual);
  const systemHeatmap = heatmapEnabled ? computeSystemHeatmap(system) : null;
  const shellHeat = systemHeatmap?.byProcessId[process.id];
  const boxHeatmaps = heatmapEnabled ? computeTurtleBoxHeatmaps(system, process) : null;

  const upstreamProcesses = Array.from(
    new Map(
      links
        .filter((l) => l.targetProcessId === process.id)
        .map((l) => [l.sourceProcessId, system.processes.find((p) => p.id === l.sourceProcessId)]),
    ).values(),
  ).filter((p): p is ProcessStep => Boolean(p));

  const downstreamProcesses = Array.from(
    new Map(
      links
        .filter((l) => l.sourceProcessId === process.id)
        .map((l) => [l.targetProcessId, system.processes.find((p) => p.id === l.targetProcessId)]),
    ).values(),
  ).filter((p): p is ProcessStep => Boolean(p));

  const renderLegBox = (
    gridClass: string,
    field: TurtleLegField,
    title: string,
    subtitle: string,
  ) => {
    const category = fieldToCategory(field);
    const color = field === 'outputs' ? OUTPUT_COLOR : CATEGORY_META[category].colorExpr;
    const assignedIds = process[field];
    const boxHeat = boxHeatmaps?.[field];

    return (
      <section
        className={`tf-card ${gridClass}`}
        style={
          heatmapEnabled && boxHeat
            ? {
                borderColor: boxHeat.color.hex,
                boxShadow: boxHeat.boxShadow,
              }
            : undefined
        }
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 8,
            paddingBottom: 6,
            borderBottom: '1px solid var(--card-border, #222a38)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700 }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: color }} />
              <span>{title}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground, #8b949e)', marginTop: 2 }}>
              {subtitle}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
            {heatmapEnabled && boxHeat && (
              <span
                className="tf-heat-badge"
                title={`Heatmap (${boxHeat.color.tier}): ${boxHeat.relationships} relationships, ${boxHeat.itemCount} items`}
                style={{
                  borderColor: boxHeat.color.rgba(0.65),
                  background: boxHeat.color.rgba(0.16),
                  color: boxHeat.color.hex,
                }}
              >
                <Flame size={10} />
                <span>
                  {boxHeat.relationships}r · {boxHeat.itemCount}i
                </span>
              </span>
            )}
            <span className="tf-node-badge">{assignedIds.length}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {assignedIds.length === 0 && (
            <div
              style={{
                fontSize: 12,
                color: 'var(--muted-foreground, #8b949e)',
                fontStyle: 'italic',
              }}
            >
              None assigned yet.
            </div>
          )}

          {assignedIds.map((itemId) => {
            const item = catalogMap[itemId];
            if (!item) return null;

            const usage = getCatalogUsage(system, itemId);
            const upstream =
              field === 'inputs'
                ? (producersByItem.get(itemId) ?? []).filter((p) => p.id !== process.id)
                : [];
            const downstream =
              field === 'outputs'
                ? (consumersByItem.get(itemId) ?? []).filter((p) => p.id !== process.id)
                : [];
            const manualUpstream =
              field === 'inputs'
                ? manualLinks.filter(
                    (l) => l.targetProcessId === process.id && l.targetItem?.id === itemId,
                  )
                : [];
            const manualDownstream =
              field === 'outputs'
                ? manualLinks.filter(
                    (l) => l.sourceProcessId === process.id && l.item.id === itemId,
                  )
                : [];

            return (
              <div
                key={itemId}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: `color-mix(in srgb, ${color} 12%, transparent)`,
                  border: `1px solid color-mix(in srgb, ${color} 34%, var(--border, #262e3d))`,
                  fontSize: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{item.name}</div>
                    {item.detail && (
                      <div style={{ color: 'var(--muted-foreground, #8b949e)', marginTop: 2 }}>
                        {item.detail}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                    {field === 'outputs' && (
                      <button
                        type="button"
                        className="tf-icon-btn"
                        style={{ color: '#c084fc' }}
                        title="Connect this output to another process input"
                        onClick={() => onConnectOutput(process.id, itemId)}
                      >
                        <Cable size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="tf-icon-btn"
                      title="Show utilization"
                      onClick={() => onJumpUtilization(itemId)}
                    >
                      <Network size={12} />
                    </button>
                    <button
                      type="button"
                      className="tf-icon-btn"
                      title="Remove"
                      onClick={() => onRemoveItem(process.id, field, itemId)}
                    >
                      <X size={12} />
                    </button>
                  </div>
                </div>

                {field === 'inputs' && (
                  <div
                    style={{
                      marginTop: 5,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                      fontSize: 12,
                      color: 'var(--muted-foreground, #8b949e)',
                    }}
                  >
                    {upstream.length > 0 ? (
                      <div>
                        Auto-linked ←{' '}
                        {upstream.map((proc, i) => (
                          <span key={proc.id}>
                            {i > 0 && ', '}
                            <button
                              type="button"
                              onClick={() => onSelectProcess(proc.id)}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'var(--link, #38bdf8)',
                                fontFamily: 'ui-monospace, monospace',
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              {proc.code}
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : manualUpstream.length === 0 ? (
                      <div>External source</div>
                    ) : null}

                    {manualUpstream.map((link) => {
                      const srcProc = system.processes.find((p) => p.id === link.sourceProcessId);
                      if (!srcProc) return null;
                      return (
                        <div
                          key={link.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 6,
                            color: '#d8b4fe',
                          }}
                        >
                          <span>
                            Manual ←{' '}
                            <button
                              type="button"
                              onClick={() => onSelectProcess(srcProc.id)}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: '#c084fc',
                                fontFamily: 'ui-monospace, monospace',
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              {srcProc.code}
                            </button>{' '}
                            ({link.item.name})
                          </span>
                          {link.manualLinkId && (
                            <button
                              type="button"
                              className="tf-icon-btn"
                              style={{ width: 18, height: 18, color: '#f87171' }}
                              title="Remove manual link"
                              onClick={() => onDeleteManualLink(link.manualLinkId!)}
                            >
                              <X size={11} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {field === 'outputs' && (
                  <div
                    style={{
                      marginTop: 5,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      fontSize: 12,
                      color: 'var(--muted-foreground, #8b949e)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      {downstream.length > 0 ? (
                        <span>
                          Auto-linked →{' '}
                          {downstream.map((proc, i) => (
                            <span key={proc.id}>
                              {i > 0 && ', '}
                              <button
                                type="button"
                                onClick={() => onSelectProcess(proc.id)}
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: 'var(--link, #38bdf8)',
                                  fontFamily: 'ui-monospace, monospace',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  padding: 0,
                                }}
                              >
                                {proc.code}
                              </button>
                            </span>
                          ))}
                        </span>
                      ) : manualDownstream.length === 0 ? (
                        <span>External deliverable</span>
                      ) : (
                        <span />
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => onConnectOutput(process.id, itemId)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#c084fc',
                            cursor: 'pointer',
                            fontSize: 12,
                            padding: 0,
                          }}
                        >
                          Connect →
                        </button>
                        {downstream.length === 0 && (
                          <button
                            type="button"
                            onClick={() => onNewLinkedProcess(itemId)}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: 'var(--link, #38bdf8)',
                              cursor: 'pointer',
                              fontSize: 12,
                              padding: 0,
                            }}
                          >
                            + Next step
                          </button>
                        )}
                      </div>
                    </div>

                    {manualDownstream.map((link) => {
                      const dstProc = system.processes.find((p) => p.id === link.targetProcessId);
                      if (!dstProc) return null;
                      return (
                        <div
                          key={link.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 6,
                            color: '#d8b4fe',
                          }}
                        >
                          <span>
                            Manual →{' '}
                            <button
                              type="button"
                              onClick={() => onSelectProcess(dstProc.id)}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: '#c084fc',
                                fontFamily: 'ui-monospace, monospace',
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              {dstProc.code}
                            </button>{' '}
                            ({link.targetItem?.name})
                          </span>
                          {link.manualLinkId && (
                            <button
                              type="button"
                              className="tf-icon-btn"
                              style={{ width: 18, height: 18, color: '#f87171' }}
                              title="Remove manual link"
                              onClick={() => onDeleteManualLink(link.manualLinkId!)}
                            >
                              <X size={11} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {field !== 'inputs' && field !== 'outputs' && usage.total > 1 && (
                  <button
                    type="button"
                    onClick={() => onJumpUtilization(itemId)}
                    style={{
                      marginTop: 5,
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--link, #38bdf8)',
                      cursor: 'pointer',
                      fontSize: 12,
                      padding: 0,
                    }}
                  >
                    Shared across {usage.total} processes ↗
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ marginTop: 'auto' }}>
          <GrowingMenuCombo
            system={system}
            process={process}
            field={field}
            onAddOrLink={onAddOrLinkItem}
          />
        </div>
      </section>
    );
  };

  return (
    <div className="tf-turtle-scroll">
      <div
        style={{
          maxWidth: 1320,
          margin: '0 auto 14px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" className="tf-btn" onClick={onBackToCanvas}>
            <ArrowLeft size={14} />
            <span>Back to Interactive Flow Canvas</span>
          </button>
          <button
            type="button"
            className="tf-btn tf-btn-danger"
            title={`Delete ${process.code} — ${process.name}`}
            onClick={() => onDeleteProcess(process.id)}
          >
            <Trash2 size={13} />
            <span>Delete Process</span>
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: 12 }}>
          {heatmapEnabled && <HeatmapLegend compact />}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 10px',
              borderRadius: 8,
              background: 'var(--card, #141922)',
              border: '1px solid var(--border, #262e3d)',
            }}
          >
            <span style={{ color: 'var(--muted-foreground, #8b949e)' }}>Upstream:</span>
            {upstreamProcesses.length === 0 ? (
              <span style={{ color: 'var(--muted-foreground, #8b949e)', fontStyle: 'italic' }}>
                External
              </span>
            ) : (
              upstreamProcesses.map((proc) => (
                <button
                  key={proc.id}
                  type="button"
                  className="tf-btn"
                  style={{ padding: '2px 7px' }}
                  onClick={() => onSelectProcess(proc.id)}
                >
                  ← {proc.code}
                </button>
              ))
            )}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 10px',
              borderRadius: 8,
              background: 'var(--card, #141922)',
              border: '1px solid var(--border, #262e3d)',
            }}
          >
            <span style={{ color: 'var(--muted-foreground, #8b949e)' }}>Downstream:</span>
            {downstreamProcesses.length === 0 ? (
              <span style={{ color: 'var(--muted-foreground, #8b949e)', fontStyle: 'italic' }}>
                External
              </span>
            ) : (
              downstreamProcesses.map((proc) => (
                <button
                  key={proc.id}
                  type="button"
                  className="tf-btn"
                  style={{ padding: '2px 7px' }}
                  onClick={() => onSelectProcess(proc.id)}
                >
                  {proc.code} →
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="tf-turtle-grid">
        {renderLegBox(
          'tf-t-res',
          'resources',
          'With What — Resources',
          'Equipment, tools, facilities, software',
        )}
        {renderLegBox('tf-t-ppl', 'people', 'Who — People', 'Roles, skills, training required')}
        {renderLegBox('tf-t-in', 'inputs', 'Inputs', 'What starts the process (auto-links)')}

        <section
          className="tf-card tf-shell-card tf-t-shl"
          style={
            heatmapEnabled && shellHeat
              ? {
                  borderColor: shellHeat.color.hex,
                  boxShadow: shellHeat.boxShadow,
                }
              : undefined
          }
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              paddingBottom: 10,
              borderBottom: '1px solid var(--card-border, #222a38)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: 'color-mix(in srgb, var(--primary, #22c55e) 16%, transparent)',
                  color: 'var(--primary, #22c55e)',
                }}
              >
                SHELL · PROCESS
              </span>
              <input
                type="text"
                value={process.code}
                onChange={(e) => onUpdateField(process.id, 'code', e.target.value)}
                aria-label="Process code"
                className="tf-input"
                style={{ width: 82, fontFamily: 'ui-monospace, monospace', fontWeight: 700 }}
              />
              {heatmapEnabled && shellHeat && (
                <span
                  className="tf-heat-badge"
                  title={`Heatmap (${shellHeat.color.tier}): ${shellHeat.relationships} relationships, ${shellHeat.itemCount} total items`}
                  style={{
                    borderColor: shellHeat.color.rgba(0.65),
                    background: shellHeat.color.rgba(0.16),
                    color: shellHeat.color.hex,
                  }}
                >
                  <Flame size={11} />
                  <span>
                    {shellHeat.relationships}r · {shellHeat.itemCount}i
                  </span>
                </span>
              )}
            </div>

            <select
              value={process.systemType}
              onChange={(e) => onUpdateField(process.id, 'systemType', e.target.value)}
              aria-label="System domain"
              className="tf-input"
              style={{ width: 'auto' }}
            >
              {SYSTEM_TYPES.map((domain) => (
                <option key={domain} value={domain}>
                  {domain}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            value={process.name}
            onChange={(e) => onUpdateField(process.id, 'name', e.target.value)}
            placeholder="Process Name..."
            className="tf-input"
            style={{ fontSize: 16, fontWeight: 700 }}
          />

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <span style={{ color: 'var(--muted-foreground, #8b949e)', flexShrink: 0 }}>Owner:</span>
            <input
              type="text"
              value={process.owner}
              onChange={(e) => onUpdateField(process.id, 'owner', e.target.value)}
              placeholder="Process Owner..."
              className="tf-input"
            />
          </div>

          <textarea
            rows={2}
            value={process.description}
            onChange={(e) => onUpdateField(process.id, 'description', e.target.value)}
            placeholder="Process scope and purpose..."
            className="tf-input"
            style={{ resize: 'vertical' }}
          />

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              paddingTop: 8,
              borderTop: '1px solid var(--card-border, #222a38)',
            }}
          >
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--muted-foreground, #8b949e)',
                textTransform: 'uppercase',
                letterSpacing: '0.03em',
              }}
            >
              Main Activities &amp; Steps ({process.activities.length})
            </span>

            {process.activities.map((activity, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 99,
                    background: 'var(--secondary, #1f2735)',
                    fontFamily: 'ui-monospace, monospace',
                    fontSize: 12,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {idx + 1}
                </span>
                <input
                  type="text"
                  value={activity}
                  onChange={(e) => {
                    const updated = [...process.activities];
                    updated[idx] = e.target.value;
                    onUpdateField(process.id, 'activities', updated);
                  }}
                  className="tf-input"
                  style={{ padding: '5px 8px' }}
                />
                <button
                  type="button"
                  className="tf-icon-btn"
                  disabled={idx === 0}
                  onClick={() => {
                    const updated = [...process.activities];
                    [updated[idx], updated[idx - 1]] = [updated[idx - 1], updated[idx]];
                    onUpdateField(process.id, 'activities', updated);
                  }}
                >
                  <ArrowUp size={12} />
                </button>
                <button
                  type="button"
                  className="tf-icon-btn"
                  disabled={idx === process.activities.length - 1}
                  onClick={() => {
                    const updated = [...process.activities];
                    [updated[idx], updated[idx + 1]] = [updated[idx + 1], updated[idx]];
                    onUpdateField(process.id, 'activities', updated);
                  }}
                >
                  <ArrowDown size={12} />
                </button>
                <button
                  type="button"
                  className="tf-icon-btn"
                  onClick={() =>
                    onUpdateField(
                      process.id,
                      'activities',
                      process.activities.filter((_, i) => i !== idx),
                    )
                  }
                >
                  <X size={12} />
                </button>
              </div>
            ))}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newActivity.trim()) return;
                onUpdateField(process.id, 'activities', [...process.activities, newActivity.trim()]);
                setNewActivity('');
              }}
              style={{ display: 'flex', gap: 6, marginTop: 2 }}
            >
              <input
                type="text"
                value={newActivity}
                onChange={(e) => setNewActivity(e.target.value)}
                placeholder="+ Add activity step and press Enter..."
                className="tf-input"
              />
              <button type="submit" className="tf-btn">
                <Plus size={13} />
                <span>Add</span>
              </button>
            </form>
          </div>
        </section>

        {renderLegBox('tf-t-out', 'outputs', 'Outputs', 'What the process delivers (auto-links)')}
        {renderLegBox(
          'tf-t-mth',
          'methods',
          'How — Methods',
          'Procedures, work instructions, forms, checklists',
        )}
        {renderLegBox('tf-t-kpi', 'criteria', 'Criteria / Measures', 'KPIs, targets, or metrics')}
      </div>
    </div>
  );
}
