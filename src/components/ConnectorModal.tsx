import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Cable, Link2, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { analyzeSystem } from '../lib/graph';
import type { ConnectorDraft, ProcessSystem, WeaveConnectionParams } from '../types/turtle';

interface ConnectorModalProps {
  open: boolean;
  draft: ConnectorDraft | null;
  system: ProcessSystem;
  onClose: () => void;
  onWeaveConnection: (params: WeaveConnectionParams) => void;
  onDeleteManualLink: (manualLinkId: string) => void;
}

const CREATE_NEW_VALUE = '__create_new__';

export function ConnectorModal({
  open,
  draft,
  system,
  onClose,
  onWeaveConnection,
  onDeleteManualLink,
}: ConnectorModalProps) {
  const { catalogMap } = useMemo(() => analyzeSystem(system), [system]);

  const [sourceProcessId, setSourceProcessId] = useState('');
  const [sourceOutputChoice, setSourceOutputChoice] = useState<string>(CREATE_NEW_VALUE);
  const [newOutputName, setNewOutputName] = useState('');

  const [targetProcessId, setTargetProcessId] = useState('');
  const [targetInputChoice, setTargetInputChoice] = useState<string>(CREATE_NEW_VALUE);
  const [newInputName, setNewInputName] = useState('');

  // When true, the target receives the exact same item as the source output (auto-link)
  const [linkSameItem, setLinkSameItem] = useState(false);
  const [customLabel, setCustomLabel] = useState('');

  useEffect(() => {
    if (!open) return;

    const initialSrcProc =
      system.processes.find((p) => p.id === draft?.sourceProcessId) ??
      (draft?.targetProcessId
        ? system.processes.find((p) => p.id !== draft.targetProcessId)
        : system.processes[0]);
    const initialSrcId = initialSrcProc?.id ?? '';

    const initialDstProc =
      system.processes.find((p) => p.id === draft?.targetProcessId && p.id !== initialSrcId) ??
      system.processes.find((p) => p.id !== initialSrcId);
    const initialDstId = initialDstProc?.id ?? '';

    const wantsNewOut = Boolean(draft?.createNewOutput) || !initialSrcProc?.outputs.length;
    const initialOutChoice = wantsNewOut
      ? CREATE_NEW_VALUE
      : draft?.sourceOutputId && initialSrcProc?.outputs.includes(draft.sourceOutputId)
        ? draft.sourceOutputId
        : (initialSrcProc?.outputs[0] ?? CREATE_NEW_VALUE);

    const wantsNewIn = Boolean(draft?.createNewInput) || !initialDstProc?.inputs.length;
    const initialInChoice = wantsNewIn
      ? CREATE_NEW_VALUE
      : draft?.targetInputId && initialDstProc?.inputs.includes(draft.targetInputId)
        ? draft.targetInputId
        : (initialDstProc?.inputs[0] ?? CREATE_NEW_VALUE);

    setSourceProcessId(initialSrcId);
    setSourceOutputChoice(initialOutChoice);
    setNewOutputName('');

    setTargetProcessId(initialDstId);
    setTargetInputChoice(initialInChoice);
    setNewInputName('');
    setCustomLabel('');

    // Smart default for "same item (auto-link)" vs "separate names (manual link)":
    // - If both sides are creating new (+ -> +), default to shared auto-linked I/O item.
    // - If existing Output -> + new Input, default to adding that same Output as Input on Target.
    // - If + new Output -> existing Input, default to adding that same Input as Output on Source (or let user type).
    // - If existing Output -> existing Input (different items), default to relating both names manually!
    if (initialOutChoice === CREATE_NEW_VALUE && initialInChoice === CREATE_NEW_VALUE) {
      setLinkSameItem(true);
    } else if (initialOutChoice !== CREATE_NEW_VALUE && initialInChoice === CREATE_NEW_VALUE) {
      setLinkSameItem(true);
    } else if (initialOutChoice === CREATE_NEW_VALUE && initialInChoice !== CREATE_NEW_VALUE) {
      setLinkSameItem(false);
    } else {
      setLinkSameItem(false);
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

  const isCreatingOutput = sourceOutputChoice === CREATE_NEW_VALUE;
  const isCreatingInput = targetInputChoice === CREATE_NEW_VALUE;

  const existingSourceOutput = !isCreatingOutput ? catalogMap[sourceOutputChoice] : undefined;
  const existingTargetInput = !isCreatingInput ? catalogMap[targetInputChoice] : undefined;

  const resolvedSourceName = isCreatingOutput
    ? newOutputName.trim()
    : (existingSourceOutput?.name ?? '');
  const resolvedTargetName = linkSameItem
    ? resolvedSourceName
    : isCreatingInput
      ? newInputName.trim()
      : (existingTargetInput?.name ?? '');

  const existingManualLinks = (system.manualLinks ?? []).filter((link) => {
    const src = system.processes.find((p) => p.id === link.sourceProcessId);
    const dst = system.processes.find((p) => p.id === link.targetProcessId);
    return Boolean(src && dst && catalogMap[link.sourceOutputId] && catalogMap[link.targetInputId]);
  });

  const handleSourceProcessChange = (nextProcId: string) => {
    setSourceProcessId(nextProcId);
    const proc = system.processes.find((p) => p.id === nextProcId);
    if (!isCreatingOutput) {
      setSourceOutputChoice(proc?.outputs[0] ?? CREATE_NEW_VALUE);
    }
    if (nextProcId === targetProcessId) {
      const nextTarget = system.processes.find((p) => p.id !== nextProcId);
      setTargetProcessId(nextTarget?.id ?? '');
      if (!isCreatingInput) {
        setTargetInputChoice(nextTarget?.inputs[0] ?? CREATE_NEW_VALUE);
      }
    }
  };

  const handleTargetProcessChange = (nextProcId: string) => {
    setTargetProcessId(nextProcId);
    const proc = system.processes.find((p) => p.id === nextProcId);
    if (!isCreatingInput) {
      setTargetInputChoice(proc?.inputs[0] ?? CREATE_NEW_VALUE);
    }
  };

  const isValidSource = isCreatingOutput
    ? newOutputName.trim().length > 0
    : Boolean(existingSourceOutput);
  const isValidTarget = linkSameItem
    ? isValidSource
    : isCreatingInput
      ? newInputName.trim().length > 0
      : Boolean(existingTargetInput);

  const willAutoLink =
    linkSameItem ||
    (!isCreatingOutput && !isCreatingInput && sourceOutputChoice === targetInputChoice) ||
    (resolvedSourceName.length > 0 &&
      resolvedSourceName.toLowerCase() === resolvedTargetName.toLowerCase());

  const canSubmit = Boolean(
    sourceProcessId &&
      targetProcessId &&
      sourceProcessId !== targetProcessId &&
      isValidSource &&
      isValidTarget,
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    onWeaveConnection({
      sourceProcessId,
      sourceOutputId: isCreatingOutput ? undefined : sourceOutputChoice,
      newSourceOutputName: isCreatingOutput ? newOutputName.trim() : undefined,
      targetProcessId,
      targetInputId: linkSameItem || isCreatingInput ? undefined : targetInputChoice,
      newTargetInputName: !linkSameItem && isCreatingInput ? newInputName.trim() : undefined,
      linkSameItem,
      label: !willAutoLink && customLabel.trim() ? customLabel.trim() : undefined,
    });
    onClose();
  };

  return (
    <div className="tf-overlay" onClick={onClose}>
      <div className="tf-modal" style={{ maxWidth: 660 }} onClick={(e) => e.stopPropagation()}>
        <div className="tf-drawer-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cable size={16} style={{ color: '#c084fc' }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>Weave Output → Input Connection</div>
              <div style={{ fontSize: 12, color: 'var(--muted-foreground, #8b949e)' }}>
                Connect existing items or create new Outputs &amp; Inputs directly on both steps.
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
          {/* Source & Target Columns */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto 1fr',
              gap: 10,
              alignItems: 'start',
            }}
          >
            {/* Source Column */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: 4,
                    color: 'var(--muted-foreground, #8b949e)',
                  }}
                >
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
                <label
                  style={{
                    display: 'block',
                    marginBottom: 4,
                    color: 'var(--chart-2, #4ade80)',
                    fontWeight: 600,
                  }}
                >
                  Source Output
                </label>
                <select
                  value={sourceOutputChoice}
                  onChange={(e) => setSourceOutputChoice(e.target.value)}
                  className="tf-input"
                >
                  <option value={CREATE_NEW_VALUE}>+ Create new output on {sourceProcess?.code}…</option>
                  {sourceOutputs.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              {isCreatingOutput && (
                <div>
                  <input
                    type="text"
                    autoFocus
                    value={newOutputName}
                    onChange={(e) => setNewOutputName(e.target.value)}
                    placeholder={`New output name for ${sourceProcess?.code ?? 'source'}...`}
                    className="tf-input"
                    style={{ borderColor: 'var(--chart-2, #4ade80)' }}
                  />
                  {existingTargetInput && !newOutputName.trim() && (
                    <button
                      type="button"
                      onClick={() => setNewOutputName(existingTargetInput.name)}
                      style={{
                        marginTop: 4,
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--link, #38bdf8)',
                        cursor: 'pointer',
                        fontSize: 11,
                        padding: 0,
                      }}
                    >
                      Use “{existingTargetInput.name}” (auto-link)
                    </button>
                  )}
                </div>
              )}
            </div>

            <div style={{ paddingTop: 52, color: willAutoLink ? 'var(--primary, #22c55e)' : '#c084fc' }}>
              <ArrowRight size={18} />
            </div>

            {/* Target Column */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: 4,
                    color: 'var(--muted-foreground, #8b949e)',
                  }}
                >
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
                <label
                  style={{
                    display: 'block',
                    marginBottom: 4,
                    color: 'var(--chart-1, #38bdf8)',
                    fontWeight: 600,
                  }}
                >
                  Target Input
                </label>
                <select
                  value={linkSameItem ? CREATE_NEW_VALUE : targetInputChoice}
                  disabled={linkSameItem}
                  onChange={(e) => {
                    setLinkSameItem(false);
                    setTargetInputChoice(e.target.value);
                  }}
                  className="tf-input"
                  style={{ opacity: linkSameItem ? 0.6 : 1 }}
                >
                  <option value={CREATE_NEW_VALUE}>
                    + Create new input on {targetProcess?.code}…
                  </option>
                  {targetInputs.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              {!linkSameItem && isCreatingInput && (
                <div>
                  <input
                    type="text"
                    autoFocus={!isCreatingOutput}
                    value={newInputName}
                    onChange={(e) => setNewInputName(e.target.value)}
                    placeholder={`New input name for ${targetProcess?.code ?? 'target'}...`}
                    className="tf-input"
                    style={{ borderColor: 'var(--chart-1, #38bdf8)' }}
                  />
                  {resolvedSourceName && !newInputName.trim() && (
                    <button
                      type="button"
                      onClick={() => setLinkSameItem(true)}
                      style={{
                        marginTop: 4,
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--primary, #22c55e)',
                        cursor: 'pointer',
                        fontSize: 11,
                        padding: 0,
                      }}
                    >
                      Match source “{resolvedSourceName}” (auto-link)
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Connection Mode Cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontWeight: 700, color: 'var(--muted-foreground, #8b949e)' }}>
              Connection Type
            </div>

            <label className={`tf-choice-card ${linkSameItem ? 'selected-green' : ''}`}>
              <input
                type="radio"
                name="weaveMode"
                checked={linkSameItem}
                onChange={() => setLinkSameItem(true)}
                style={{ accentColor: 'var(--primary, #22c55e)', marginTop: 2 }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                  <Plus size={13} style={{ color: 'var(--primary, #22c55e)' }} />
                  <span>
                    Shared I/O Item (Auto-Link) — Add{' '}
                    {resolvedSourceName ? `“${resolvedSourceName}”` : 'Output'} as Input on{' '}
                    {targetProcess?.code ?? 'Target'}
                  </span>
                </div>
                <div style={{ color: 'var(--muted-foreground, #8b949e)', marginTop: 3 }}>
                  {isCreatingOutput
                    ? `Creates “${resolvedSourceName || 'new item'}” as an Output on ${sourceProcess?.code} and adds the matching Input to ${targetProcess?.code} so they auto-link.`
                    : `Adds “${resolvedSourceName}” to ${targetProcess?.code}'s Inputs so both processes share the exact item and auto-link.`}
                </div>
              </div>
            </label>

            <label className={`tf-choice-card ${!linkSameItem ? 'selected' : ''}`}>
              <input
                type="radio"
                name="weaveMode"
                checked={!linkSameItem}
                onChange={() => setLinkSameItem(false)}
                style={{ accentColor: '#a855f7', marginTop: 2 }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                  <Link2 size={13} style={{ color: '#c084fc' }} />
                  <span>Separate Output &amp; Input Names (Manual Relationship)</span>
                </div>
                <div style={{ color: 'var(--muted-foreground, #8b949e)', marginTop: 3 }}>
                  Connect{' '}
                  <strong>{resolvedSourceName || 'source output'}</strong> →{' '}
                  <strong>{resolvedTargetName || 'target input'}</strong> while keeping separate
                  names (and creating any new Output/Input you typed above).
                </div>
                {!linkSameItem && !willAutoLink && (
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
          </div>

          {/* Live Weave Preview */}
          <div className="tf-weave-preview">
            <Sparkles
              size={13}
              style={{ color: willAutoLink ? 'var(--primary, #22c55e)' : '#c084fc', flexShrink: 0 }}
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <span className="tf-node-code">{sourceProcess?.code}</span>{' '}
              <span style={{ color: 'var(--chart-2, #4ade80)', fontWeight: 600 }}>
                {isCreatingOutput ? '+ New Output: ' : ''}
                {resolvedSourceName || '…'}
              </span>{' '}
              <span
                style={{
                  color: willAutoLink ? 'var(--primary, #22c55e)' : '#c084fc',
                  fontWeight: 700,
                }}
              >
                {willAutoLink ? '──(Auto-Link)──▶' : '──(Manual)──▶'}
              </span>{' '}
              <span className="tf-node-code">{targetProcess?.code}</span>{' '}
              <span style={{ color: 'var(--chart-1, #38bdf8)', fontWeight: 600 }}>
                {linkSameItem || isCreatingInput ? '+ New Input: ' : ''}
                {resolvedTargetName || '…'}
              </span>
            </div>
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
                ...(!willAutoLink
                  ? { background: '#a855f7', borderColor: '#a855f7', color: '#ffffff' }
                  : {}),
              }}
            >
              {willAutoLink ? 'Weave Auto-Link Connection' : 'Weave Manual Relationship'}
            </button>
          </div>

          {/* Existing manual links list */}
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
