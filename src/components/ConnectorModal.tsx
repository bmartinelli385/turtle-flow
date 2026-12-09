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
  const [outputMode, setOutputMode] = useState<'new' | 'existing'>('new');
  const [sourceOutputId, setSourceOutputId] = useState('');
  const [newOutputName, setNewOutputName] = useState('');

  const [targetProcessId, setTargetProcessId] = useState('');
  const [inputMode, setInputMode] = useState<'new' | 'existing'>('new');
  const [targetInputId, setTargetInputId] = useState('');
  const [newInputName, setNewInputName] = useState('');

  const [matchOutputName, setMatchOutputName] = useState(true);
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

    const startNewOut = Boolean(draft?.createNewOutput) || !initialSrcProc?.outputs.length;
    const initialOutId =
      draft?.sourceOutputId && initialSrcProc?.outputs.includes(draft.sourceOutputId)
        ? draft.sourceOutputId
        : (initialSrcProc?.outputs[0] ?? '');

    const startNewIn = Boolean(draft?.createNewInput) || !initialDstProc?.inputs.length;
    const initialInId =
      draft?.targetInputId && initialDstProc?.inputs.includes(draft.targetInputId)
        ? draft.targetInputId
        : (initialDstProc?.inputs[0] ?? '');

    setSourceProcessId(initialSrcId);
    setOutputMode(startNewOut ? 'new' : 'existing');
    setSourceOutputId(initialOutId);
    setNewOutputName('');

    setTargetProcessId(initialDstId);
    setInputMode(startNewIn ? 'new' : 'existing');
    setTargetInputId(initialInId);
    setNewInputName('');
    setCustomLabel('');

    // When target side is creating a new input, default to matching the output name (auto-link);
    // user can uncheck or type a different input name right in the Input field.
    setMatchOutputName(startNewIn);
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

  const existingSourceOutput = outputMode === 'existing' ? catalogMap[sourceOutputId] : undefined;
  const existingTargetInput = inputMode === 'existing' ? catalogMap[targetInputId] : undefined;

  const resolvedSourceName =
    outputMode === 'new' ? newOutputName.trim() : (existingSourceOutput?.name ?? '');

  const isLinkedSameItem = inputMode === 'new' && matchOutputName;

  const resolvedTargetName = isLinkedSameItem
    ? resolvedSourceName
    : inputMode === 'new'
      ? newInputName.trim()
      : (existingTargetInput?.name ?? '');

  const willAutoLink =
    isLinkedSameItem ||
    (outputMode === 'existing' && inputMode === 'existing' && sourceOutputId === targetInputId) ||
    (resolvedSourceName.length > 0 &&
      resolvedSourceName.toLowerCase() === resolvedTargetName.toLowerCase());

  const isValidSource =
    outputMode === 'new' ? newOutputName.trim().length > 0 : Boolean(existingSourceOutput);
  const isValidTarget = isLinkedSameItem
    ? isValidSource
    : inputMode === 'new'
      ? newInputName.trim().length > 0
      : Boolean(existingTargetInput);

  const canSubmit = Boolean(
    sourceProcessId &&
      targetProcessId &&
      sourceProcessId !== targetProcessId &&
      isValidSource &&
      isValidTarget,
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
    if (outputMode === 'existing' && !proc?.outputs.length) {
      setOutputMode('new');
    }
    if (nextProcId === targetProcessId) {
      const nextTarget = system.processes.find((p) => p.id !== nextProcId);
      setTargetProcessId(nextTarget?.id ?? '');
      setTargetInputId(nextTarget?.inputs[0] ?? '');
    }
  };

  const handleTargetProcessChange = (nextProcId: string) => {
    setTargetProcessId(nextProcId);
    const proc = system.processes.find((p) => p.id === nextProcId);
    setTargetInputId(proc?.inputs[0] ?? '');
    if (inputMode === 'existing' && !proc?.inputs.length) {
      setInputMode('new');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    onWeaveConnection({
      sourceProcessId,
      sourceOutputId: outputMode === 'existing' ? sourceOutputId : undefined,
      newSourceOutputName: outputMode === 'new' ? newOutputName.trim() : undefined,
      targetProcessId,
      targetInputId: inputMode === 'existing' ? targetInputId : undefined,
      newTargetInputName: inputMode === 'new' && !matchOutputName ? newInputName.trim() : undefined,
      linkSameItem: isLinkedSameItem,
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
              <div style={{ fontWeight: 700, fontSize: 14 }}>Name Output &amp; Input Connection</div>
              <div style={{ fontSize: 12, color: 'var(--muted-foreground, #8b949e)' }}>
                Name the new Output and Input (or link existing ones) between these two processes.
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
          {/* Side-by-side Output & Input naming cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto 1fr',
              gap: 10,
              alignItems: 'stretch',
            }}
          >
            {/* Output Card */}
            <div className="tf-io-side-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontWeight: 700, color: 'var(--chart-2, #4ade80)' }}>Output</span>
                <div className="tf-mini-seg">
                  <button
                    type="button"
                    className={outputMode === 'new' ? 'active' : ''}
                    onClick={() => setOutputMode('new')}
                  >
                    + New
                  </button>
                  <button
                    type="button"
                    disabled={sourceOutputs.length === 0}
                    className={outputMode === 'existing' ? 'active' : ''}
                    onClick={() => {
                      setOutputMode('existing');
                      if (!sourceOutputId && sourceOutputs[0]) {
                        setSourceOutputId(sourceOutputs[0].id);
                      }
                    }}
                  >
                    Existing
                  </button>
                </div>
              </div>

              <select
                aria-label="Source process"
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

              {outputMode === 'new' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <label style={{ color: 'var(--muted-foreground, #8b949e)' }}>
                    Output Name (added to {sourceProcess?.code})
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={newOutputName}
                    onChange={(e) => setNewOutputName(e.target.value)}
                    placeholder="e.g., Machined Part"
                    className="tf-input"
                    style={{ borderColor: 'var(--chart-2, #4ade80)' }}
                  />
                  {existingTargetInput && !newOutputName.trim() && (
                    <button
                      type="button"
                      onClick={() => setNewOutputName(existingTargetInput.name)}
                      style={{
                        alignSelf: 'flex-start',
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
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <label style={{ color: 'var(--muted-foreground, #8b949e)' }}>
                    Existing Output on {sourceProcess?.code}
                  </label>
                  <select
                    aria-label="Existing source output"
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
                </div>
              )}
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                color: willAutoLink ? 'var(--primary, #22c55e)' : '#c084fc',
              }}
            >
              <ArrowRight size={18} />
            </div>

            {/* Input Card */}
            <div className="tf-io-side-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontWeight: 700, color: 'var(--chart-1, #38bdf8)' }}>Input</span>
                <div className="tf-mini-seg">
                  <button
                    type="button"
                    className={inputMode === 'new' ? 'active' : ''}
                    onClick={() => setInputMode('new')}
                  >
                    + New
                  </button>
                  <button
                    type="button"
                    disabled={targetInputs.length === 0}
                    className={inputMode === 'existing' ? 'active' : ''}
                    onClick={() => {
                      setInputMode('existing');
                      setMatchOutputName(false);
                      if (!targetInputId && targetInputs[0]) {
                        setTargetInputId(targetInputs[0].id);
                      }
                    }}
                  >
                    Existing
                  </button>
                </div>
              </div>

              <select
                aria-label="Target process"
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

              {inputMode === 'new' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <label style={{ color: 'var(--muted-foreground, #8b949e)' }}>
                    Input Name (added to {targetProcess?.code})
                  </label>
                  <input
                    type="text"
                    autoFocus={outputMode === 'existing' && !matchOutputName}
                    value={matchOutputName ? resolvedSourceName : newInputName}
                    onChange={(e) => {
                      if (matchOutputName) setMatchOutputName(false);
                      setNewInputName(e.target.value);
                    }}
                    placeholder="e.g., Raw Materials"
                    className="tf-input"
                    style={{
                      borderColor: matchOutputName
                        ? 'var(--primary, #22c55e)'
                        : 'var(--chart-1, #38bdf8)',
                    }}
                  />
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 11,
                      color: 'var(--muted-foreground, #8b949e)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={matchOutputName}
                      onChange={(e) => setMatchOutputName(e.target.checked)}
                      style={{ accentColor: 'var(--primary, #22c55e)' }}
                    />
                    <span>Same name as Output (Auto-Link)</span>
                  </label>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <label style={{ color: 'var(--muted-foreground, #8b949e)' }}>
                    Existing Input on {targetProcess?.code}
                  </label>
                  <select
                    aria-label="Existing target input"
                    value={targetInputId}
                    onChange={(e) => setTargetInputId(e.target.value)}
                    className="tf-input"
                  >
                    {targetInputs.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                  {resolvedSourceName && (
                    <button
                      type="button"
                      onClick={() => {
                        setInputMode('new');
                        setMatchOutputName(true);
                      }}
                      style={{
                        alignSelf: 'flex-start',
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--primary, #22c55e)',
                        cursor: 'pointer',
                        fontSize: 11,
                        padding: 0,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <Plus size={11} /> Or add “{resolvedSourceName}” as Input on {targetProcess?.code}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Optional label when names differ */}
          {!willAutoLink && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Link2 size={13} style={{ color: '#c084fc', flexShrink: 0 }} />
              <input
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="Optional connection label (defaults to Output → Input)..."
                className="tf-input"
              />
            </div>
          )}

          {/* Live Weave Preview */}
          <div className="tf-weave-preview">
            <Sparkles
              size={13}
              style={{ color: willAutoLink ? 'var(--primary, #22c55e)' : '#c084fc', flexShrink: 0 }}
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <span className="tf-node-code">{sourceProcess?.code}</span>{' '}
              <span style={{ color: 'var(--chart-2, #4ade80)', fontWeight: 600 }}>
                {outputMode === 'new' ? '+ New Output: ' : ''}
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
                {inputMode === 'new' ? '+ New Input: ' : ''}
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
              {willAutoLink ? 'Create & Auto-Link' : 'Create & Connect'}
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
