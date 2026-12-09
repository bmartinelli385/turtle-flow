import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Cable, Link2, Plus, Trash2, X } from 'lucide-react';
import { analyzeSystem } from '../lib/graph';
import type { ConnectorDraft, ProcessSystem } from '../types/turtle';

interface ConnectorModalProps {
  open: boolean;
  draft: ConnectorDraft | null;
  system: ProcessSystem;
  onClose: () => void;
  onCreateManualLink: (params: {
    sourceProcessId: string;
    sourceOutputId: string;
    targetProcessId: string;
    targetInputId: string;
    label?: string;
  }) => void;
  onAddOutputAsTargetInput: (params: {
    sourceProcessId: string;
    sourceOutputId: string;
    targetProcessId: string;
  }) => void;
  onDeleteManualLink: (manualLinkId: string) => void;
}

type ConnectionAction = 'relate_existing' | 'add_as_input';

export function ConnectorModal({
  open,
  draft,
  system,
  onClose,
  onCreateManualLink,
  onAddOutputAsTargetInput,
  onDeleteManualLink,
}: ConnectorModalProps) {
  const { catalogMap } = useMemo(() => analyzeSystem(system), [system]);

  const [sourceProcessId, setSourceProcessId] = useState('');
  const [sourceOutputId, setSourceOutputId] = useState('');
  const [targetProcessId, setTargetProcessId] = useState('');
  const [targetInputId, setTargetInputId] = useState('');
  const [action, setAction] = useState<ConnectionAction>('relate_existing');
  const [customLabel, setCustomLabel] = useState('');

  useEffect(() => {
    if (!open) return;

    const initialSrcProc =
      system.processes.find((p) => p.id === draft?.sourceProcessId) ?? system.processes[0];
    const initialSrcId = initialSrcProc?.id ?? '';
    const initialOutId =
      draft?.sourceOutputId && initialSrcProc?.outputs.includes(draft.sourceOutputId)
        ? draft.sourceOutputId
        : (initialSrcProc?.outputs[0] ?? '');

    const initialDstProc =
      system.processes.find((p) => p.id === draft?.targetProcessId && p.id !== initialSrcId) ??
      system.processes.find((p) => p.id !== initialSrcId);
    const initialDstId = initialDstProc?.id ?? '';
    const initialInId =
      draft?.targetInputId && initialDstProc?.inputs.includes(draft.targetInputId)
        ? draft.targetInputId
        : (initialDstProc?.inputs[0] ?? '');

    setSourceProcessId(initialSrcId);
    setSourceOutputId(initialOutId);
    setTargetProcessId(initialDstId);
    setTargetInputId(initialInId);
    setCustomLabel('');

    // If user targeted a specific input that differs from source output, default to relating them;
    // if target has no inputs yet, default to adding the source output as an input on target.
    if (initialDstProc && initialDstProc.inputs.length === 0) {
      setAction('add_as_input');
    } else if (draft?.targetInputId && draft.targetInputId !== initialOutId) {
      setAction('relate_existing');
    } else {
      setAction('relate_existing');
    }
  }, [open, draft, system.processes]);

  if (!open) return null;

  const sourceProcess = system.processes.find((p) => p.id === sourceProcessId);
  const targetProcess = system.processes.find((p) => p.id === targetProcessId);
  const availableTargets = system.processes.filter((p) => p.id !== sourceProcessId);

  const sourceOutputs = (sourceProcess?.outputs ?? [])
    .map((id) => catalogMap[id])
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const targetInputs = (targetProcess?.inputs ?? [])
    .map((id) => catalogMap[id])
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const selectedOutput = catalogMap[sourceOutputId];
  const selectedInput = catalogMap[targetInputId];

  const targetAlreadyHasOutputAsInput = Boolean(
    targetProcess && sourceOutputId && targetProcess.inputs.includes(sourceOutputId),
  );

  const existingManualLinks = (system.manualLinks ?? []).filter((link) => {
    const src = system.processes.find((p) => p.id === link.sourceProcessId);
    const dst = system.processes.find((p) => p.id === link.targetProcessId);
    return Boolean(src && dst && catalogMap[link.sourceOutputId] && catalogMap[link.targetInputId]);
  });

  const handleSourceProcessChange = (nextProcId: string) => {
    setSourceProcessId(nextProcId);
    const proc = system.processes.find((p) => p.id === nextProcId);
    setSourceOutputId(proc?.outputs[0] ?? '');
    if (nextProcId === targetProcessId) {
      const nextTarget = system.processes.find((p) => p.id !== nextProcId);
      setTargetProcessId(nextTarget?.id ?? '');
      setTargetInputId(nextTarget?.inputs[0] ?? '');
    }
  };

  const handleTargetProcessChange = (nextProcId: string) => {
    setTargetProcessId(nextProcId);
    const proc = system.processes.find((p) => p.id === nextProcId);
    const firstInput = proc?.inputs[0] ?? '';
    setTargetInputId(firstInput);
    if (!firstInput) {
      setAction('add_as_input');
    }
  };

  const canSubmit =
    Boolean(sourceProcessId && sourceOutputId && targetProcessId && sourceProcessId !== targetProcessId) &&
    (action === 'add_as_input' ? !targetAlreadyHasOutputAsInput : Boolean(targetInputId));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    if (action === 'add_as_input') {
      onAddOutputAsTargetInput({
        sourceProcessId,
        sourceOutputId,
        targetProcessId,
      });
    } else {
      onCreateManualLink({
        sourceProcessId,
        sourceOutputId,
        targetProcessId,
        targetInputId,
        label: customLabel.trim() || undefined,
      });
    }
    onClose();
  };

  return (
    <div className="tf-overlay" onClick={onClose}>
      <div className="tf-modal" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
        <div className="tf-drawer-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cable size={16} style={{ color: '#c084fc' }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>Connect Output → Input</div>
              <div style={{ fontSize: 12, color: 'var(--muted-foreground, #8b949e)' }}>
                Relate differently named items or add the output directly as a target input.
              </div>
            </div>
          </div>
          <button type="button" className="tf-icon-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{
            padding: 16,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            fontSize: 12,
          }}
        >
          {/* Source & Target selectors */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 10, alignItems: 'end' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <label style={{ display: 'block', marginBottom: 4, color: 'var(--muted-foreground, #8b949e)' }}>
                  Source Process
                </label>
                <select
                  value={sourceProcessId}
                  onChange={(e) => handleSourceProcessChange(e.target.value)}
                  className="tf-input"
                >
                  {system.processes.map((proc) => (
                    <option key={proc.id} value={proc.id}>
                      {proc.code} · {proc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: 4, color: 'var(--chart-2, #4ade80)', fontWeight: 600 }}>
                  Source Output
                </label>
                {sourceOutputs.length === 0 ? (
                  <div
                    className="tf-input"
                    style={{ color: 'var(--muted-foreground, #8b949e)', fontStyle: 'italic' }}
                  >
                    No outputs on this process yet
                  </div>
                ) : (
                  <select
                    value={sourceOutputId}
                    onChange={(e) => setSourceOutputId(e.target.value)}
                    className="tf-input"
                  >
                    {sourceOutputs.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div style={{ paddingBottom: 8, color: '#c084fc' }}>
              <ArrowRight size={18} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <label style={{ display: 'block', marginBottom: 4, color: 'var(--muted-foreground, #8b949e)' }}>
                  Target Process
                </label>
                <select
                  value={targetProcessId}
                  onChange={(e) => handleTargetProcessChange(e.target.value)}
                  className="tf-input"
                >
                  {availableTargets.map((proc) => (
                    <option key={proc.id} value={proc.id}>
                      {proc.code} · {proc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: 4, color: 'var(--chart-1, #38bdf8)', fontWeight: 600 }}>
                  Target Input
                </label>
                {targetInputs.length === 0 ? (
                  <div
                    className="tf-input"
                    style={{ color: 'var(--muted-foreground, #8b949e)', fontStyle: 'italic' }}
                  >
                    No existing inputs on target
                  </div>
                ) : (
                  <select
                    value={targetInputId}
                    onChange={(e) => {
                      setTargetInputId(e.target.value);
                      setAction('relate_existing');
                    }}
                    disabled={action === 'add_as_input'}
                    className="tf-input"
                    style={{ opacity: action === 'add_as_input' ? 0.55 : 1 }}
                  >
                    {targetInputs.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* Connection mode cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontWeight: 700, color: 'var(--muted-foreground, #8b949e)' }}>
              How should these connect?
            </div>

            <label
              className={`tf-choice-card ${action === 'relate_existing' ? 'selected' : ''}`}
              style={{ opacity: targetInputs.length === 0 ? 0.5 : 1 }}
            >
              <input
                type="radio"
                name="connectAction"
                checked={action === 'relate_existing'}
                disabled={targetInputs.length === 0}
                onChange={() => setAction('relate_existing')}
                style={{ accentColor: '#a855f7', marginTop: 2 }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                  <Link2 size={13} style={{ color: '#c084fc' }} />
                  <span>Relate Output → Existing Input (keep both names)</span>
                </div>
                <div style={{ color: 'var(--muted-foreground, #8b949e)', marginTop: 3 }}>
                  {selectedOutput && selectedInput ? (
                    <>
                      Links <strong>{selectedOutput.name}</strong> →{' '}
                      <strong>{selectedInput.name}</strong> as a manual relationship even though
                      their names differ.
                    </>
                  ) : (
                    'Select an existing input on the target process to create a manual relationship.'
                  )}
                </div>
                {action === 'relate_existing' && targetInputs.length > 0 && (
                  <input
                    type="text"
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder="Optional edge label (defaults to Output → Input)..."
                    className="tf-input"
                    style={{ marginTop: 8 }}
                  />
                )}
              </div>
            </label>

            <label className={`tf-choice-card ${action === 'add_as_input' ? 'selected-green' : ''}`}>
              <input
                type="radio"
                name="connectAction"
                checked={action === 'add_as_input'}
                onChange={() => setAction('add_as_input')}
                style={{ accentColor: 'var(--primary, #22c55e)', marginTop: 2 }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                  <Plus size={13} style={{ color: 'var(--primary, #22c55e)' }} />
                  <span>
                    Add {selectedOutput ? `“${selectedOutput.name}”` : 'Source Output'} as an Input
                    on {targetProcess?.code ?? 'Target'}
                  </span>
                </div>
                <div style={{ color: 'var(--muted-foreground, #8b949e)', marginTop: 3 }}>
                  {targetAlreadyHasOutputAsInput
                    ? `${targetProcess?.code} already has “${selectedOutput?.name}” as an Input (already auto-linked).`
                    : `Adds “${selectedOutput?.name ?? 'this output'}” to ${targetProcess?.code ?? 'target'}'s Inputs so they auto-link directly.`}
                </div>
              </div>
            </label>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 8,
              paddingTop: 8,
              borderTop: '1px solid var(--card-border, #222a38)',
            }}
          >
            <button type="button" className="tf-btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="tf-btn tf-btn-primary"
              style={{
                opacity: canSubmit ? 1 : 0.45,
                cursor: canSubmit ? 'pointer' : 'not-allowed',
                ...(action === 'relate_existing'
                  ? { background: '#a855f7', borderColor: '#a855f7', color: '#ffffff' }
                  : {}),
              }}
            >
              {action === 'add_as_input'
                ? `Add Input & Auto-Link`
                : 'Create Manual Relationship'}
            </button>
          </div>

          {/* Existing manual links list for quick management */}
          {existingManualLinks.length > 0 && (
            <div
              style={{
                paddingTop: 10,
                borderTop: '1px solid var(--card-border, #222a38)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ fontWeight: 700, color: 'var(--muted-foreground, #8b949e)' }}>
                Existing Manual Relationships ({existingManualLinks.length})
              </div>
              {existingManualLinks.map((link) => {
                const src = system.processes.find((p) => p.id === link.sourceProcessId);
                const dst = system.processes.find((p) => p.id === link.targetProcessId);
                const outItem = catalogMap[link.sourceOutputId];
                const inItem = catalogMap[link.targetInputId];
                return (
                  <div
                    key={link.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '6px 9px',
                      borderRadius: 7,
                      background: 'color-mix(in srgb, #a855f7 12%, transparent)',
                      border: '1px solid color-mix(in srgb, #a855f7 38%, var(--border, #262e3d))',
                    }}
                  >
                    <div style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <span className="tf-node-code">{src?.code}</span>{' '}
                      <span>{outItem?.name}</span>{' '}
                      <span style={{ color: '#c084fc', fontWeight: 700 }}>→</span>{' '}
                      <span className="tf-node-code">{dst?.code}</span>{' '}
                      <span>{inItem?.name}</span>
                      {link.label && (
                        <span style={{ color: 'var(--muted-foreground, #8b949e)' }}>
                          {' '}
                          ({link.label})
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="tf-icon-btn"
                      style={{ color: 'var(--error, #f87171)', flexShrink: 0 }}
                      title="Remove manual relationship"
                      onClick={() => onDeleteManualLink(link.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
