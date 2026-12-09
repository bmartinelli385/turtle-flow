import { useState } from 'react';
import { ArrowDown, ArrowUp, Cable, Copy, Maximize2, Network, Plus, Trash2, X } from 'lucide-react';
import { analyzeSystem, getCatalogUsage } from '../lib/graph';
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

const LEG_SECTIONS: readonly { field: TurtleLegField; title: string; subtitle: string }[] = [
  { field: 'inputs', title: 'Inputs', subtitle: 'Triggers, materials, specs (auto-links)' },
  { field: 'outputs', title: 'Outputs', subtitle: 'Deliverables, goods, records (auto-links)' },
  { field: 'resources', title: 'With What — Resources', subtitle: 'Equipment, tools, facilities, software' },
  { field: 'people', title: 'Who — People', subtitle: 'Roles, skills, training required' },
  { field: 'methods', title: 'How — Methods', subtitle: 'SOPs, work instructions, checklists' },
  { field: 'criteria', title: 'Criteria / Measures', subtitle: 'KPIs, targets, quality metrics' },
];

interface TurtleInspectorDrawerProps {
  system: ProcessSystem;
  process: ProcessStep | null;
  onClose: () => void;
  onOpenFullTurtle: (processId: string) => void;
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
  onDuplicateProcess: (processId: string) => void;
  onDeleteProcess: (processId: string) => void;
  onNewLinkedProcess: (outputItemId: string) => void;
  onConnectOutput: (sourceProcessId: string, outputItemId: string) => void;
  onDeleteManualLink: (manualLinkId: string) => void;
  onJumpUtilization: (itemId: string) => void;
}

export function TurtleInspectorDrawer({
  system,
  process,
  onClose,
  onOpenFullTurtle,
  onSelectProcess,
  onUpdateField,
  onAddOrLinkItem,
  onRemoveItem,
  onDuplicateProcess,
  onDeleteProcess,
  onNewLinkedProcess,
  onConnectOutput,
  onDeleteManualLink,
  onJumpUtilization,
}: TurtleInspectorDrawerProps) {
  const [newActivity, setNewActivity] = useState('');

  if (!process) return null;

  const { catalogMap, producersByItem, consumersByItem, links } = analyzeSystem(system);
  const manualLinks = links.filter((link) => link.manual);

  const addActivity = () => {
    const trimmed = newActivity.trim();
    if (!trimmed) return;
    onUpdateField(process.id, 'activities', [...process.activities, trimmed]);
    setNewActivity('');
  };

  const moveActivity = (index: number, delta: number) => {
    const list = [...process.activities];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    onUpdateField(process.id, 'activities', list);
  };

  return (
    <aside className="tf-drawer" aria-label="Process Turtle Editor">
      <div className="tf-drawer-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span className="tf-node-code">{process.code}</span>
          <span
            style={{
              fontSize: 13,
              fontWeight: 700,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            Turtle Inspector
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="tf-btn"
            style={{ padding: '4px 8px' }}
            title="Expand to full 6-box Turtle Diagram layout"
            onClick={() => onOpenFullTurtle(process.id)}
          >
            <Maximize2 size={12} />
            <span>Turtle View</span>
          </button>
          <button
            type="button"
            className="tf-icon-btn"
            title="Duplicate"
            onClick={() => onDuplicateProcess(process.id)}
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            className="tf-icon-btn"
            style={{ color: 'var(--error, #f87171)' }}
            title="Delete process"
            onClick={() => onDeleteProcess(process.id)}
          >
            <Trash2 size={14} />
          </button>
          <button type="button" className="tf-icon-btn" title="Close drawer" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="tf-drawer-body">
        <section className="tf-card" style={{ borderColor: 'var(--primary, #22c55e)' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              value={process.code}
              onChange={(e) => onUpdateField(process.id, 'code', e.target.value)}
              aria-label="Process code"
              className="tf-input"
              style={{ width: 84, fontFamily: 'ui-monospace, monospace', fontWeight: 700 }}
            />
            <select
              value={process.systemType}
              onChange={(e) => onUpdateField(process.id, 'systemType', e.target.value)}
              aria-label="System domain"
              className="tf-input"
              style={{ flex: 1 }}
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
            placeholder="Process Name (Shell)"
            className="tf-input"
            style={{ fontSize: 14, fontWeight: 600 }}
          />

          <input
            type="text"
            value={process.owner}
            onChange={(e) => onUpdateField(process.id, 'owner', e.target.value)}
            placeholder="Process Owner..."
            className="tf-input"
          />

          <textarea
            rows={2}
            value={process.description}
            onChange={(e) => onUpdateField(process.id, 'description', e.target.value)}
            placeholder="Scope and purpose..."
            className="tf-input"
            style={{ resize: 'vertical' }}
          />

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              paddingTop: 6,
              borderTop: '1px solid var(--card-border, #222a38)',
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted-foreground, #8b949e)' }}>
              Main Activities / Steps ({process.activities.length})
            </span>

            {process.activities.map((activity, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span
                  style={{
                    width: 20,
                    height: 20,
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
                  style={{ padding: '4px 8px' }}
                />
                <button
                  type="button"
                  className="tf-icon-btn"
                  onClick={() => moveActivity(idx, -1)}
                  disabled={idx === 0}
                  title="Move up"
                >
                  <ArrowUp size={12} />
                </button>
                <button
                  type="button"
                  className="tf-icon-btn"
                  onClick={() => moveActivity(idx, 1)}
                  disabled={idx === process.activities.length - 1}
                  title="Move down"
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
                  title="Remove step"
                >
                  <X size={12} />
                </button>
              </div>
            ))}

            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                value={newActivity}
                onChange={(e) => setNewActivity(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addActivity();
                  }
                }}
                placeholder="+ Add activity step..."
                className="tf-input"
              />
              <button type="button" className="tf-btn" onClick={addActivity}>
                <Plus size={13} />
              </button>
            </div>
          </div>
        </section>

        {LEG_SECTIONS.map(({ field, title, subtitle }) => {
          const category = fieldToCategory(field);
          const color = field === 'outputs' ? OUTPUT_COLOR : CATEGORY_META[category].colorExpr;
          const assignedIds = process[field];

          return (
            <section key={field} className="tf-card">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: color }} />
                    <span>{title}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted-foreground, #8b949e)', marginTop: 2 }}>
                    {subtitle}
                  </div>
                </div>
                <span className="tf-node-badge">{assignedIds.length}</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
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
                        padding: '7px 9px',
                        borderRadius: 8,
                        background: `color-mix(in srgb, ${color} 12%, transparent)`,
                        border: `1px solid color-mix(in srgb, ${color} 35%, var(--border, #262e3d))`,
                        fontSize: 12,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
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
                            title="Inspect in Utilization Mode"
                            onClick={() => onJumpUtilization(itemId)}
                          >
                            <Network size={12} />
                          </button>
                          <button
                            type="button"
                            className="tf-icon-btn"
                            title="Remove from process"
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
                              Auto-linked from{' '}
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
                            const srcProc = system.processes.find(
                              (p) => p.id === link.sourceProcessId,
                            );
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
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                            }}
                          >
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
                              <span>Final / external deliverable</span>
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
                            const dstProc = system.processes.find(
                              (p) => p.id === link.targetProcessId,
                            );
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
                          Used in {usage.total} processes → View Utilization
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <GrowingMenuCombo
                system={system}
                process={process}
                field={field}
                onAddOrLink={onAddOrLinkItem}
              />
            </section>
          );
        })}
      </div>
    </aside>
  );
}
