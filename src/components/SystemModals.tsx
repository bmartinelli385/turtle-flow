import { useEffect, useState } from 'react';
import { AlertTriangle, Copy, FolderPlus, Plus, Trash2, X } from 'lucide-react';
import { TEMPLATE_CATALOG } from '../data/templates';
import { analyzeSystem, getCatalogUsage } from '../lib/graph';
import {
  CATEGORY_META,
  SYSTEM_TYPES,
  type ActiveModal,
  type AutoLinkDeleteDraft,
  type CatalogCategory,
  type NewProcessDraft,
  type ProcessSystem,
  type TemplateKey,
} from '../types/turtle';

interface SystemModalsProps {
  modal: ActiveModal;
  system: ProcessSystem;
  onClose: () => void;
  onCreateProcess: (draft: NewProcessDraft) => void;
  onCreateProject: (params: { name: string; description?: string; templateKey: TemplateKey }) => void;
  onAddCatalogDirect: (category: CatalogCategory, name: string, detail: string) => void;
  onUpdateCatalogItem: (itemId: string, name: string, detail: string) => void;
  onDeleteCatalogItem: (itemId: string) => void;
  onSwitchRegistryCategory: (category: CatalogCategory) => void;
  onRenameSystem: (name: string) => void;
  onConfirmDeleteAutoLink: (
    draft: AutoLinkDeleteDraft,
    side: 'target_input' | 'source_output' | 'both',
  ) => void;
  onConfirmDeleteProcess: (processId: string) => void;
  onNotify: (message: string) => void;
}

export function SystemModals({
  modal,
  system,
  onClose,
  onCreateProcess,
  onCreateProject,
  onAddCatalogDirect,
  onUpdateCatalogItem,
  onDeleteCatalogItem,
  onSwitchRegistryCategory,
  onRenameSystem,
  onConfirmDeleteAutoLink,
  onConfirmDeleteProcess,
  onNotify,
}: SystemModalsProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [systemType, setSystemType] = useState<string>('Manufacturing');
  const [owner, setOwner] = useState('');
  const [description, setDescription] = useState('');
  const [newCatalogName, setNewCatalogName] = useState('');
  const [newCatalogDetail, setNewCatalogDetail] = useState('');
  const [systemNameDraft, setSystemNameDraft] = useState(system.systemName);
  const [projectNameDraft, setProjectNameDraft] = useState('');
  const [projectDescDraft, setProjectDescDraft] = useState('');
  const [projectTemplate, setProjectTemplate] = useState<TemplateKey>('blank');

  useEffect(() => {
    if (modal.kind === 'rename_system') {
      setSystemNameDraft(system.systemName);
    } else if (modal.kind === 'new_project') {
      setProjectNameDraft('');
      setProjectDescDraft('');
      setProjectTemplate('blank');
    }
  }, [modal.kind, system.systemName]);

  if (modal.kind === 'none') return null;

  if (modal.kind === 'new_project') {
    const selectedTemplateMeta = TEMPLATE_CATALOG.find((t) => t.key === projectTemplate);

    return (
      <div className="tf-overlay" onClick={onClose}>
        <div className="tf-modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
          <div className="tf-drawer-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FolderPlus size={16} style={{ color: 'var(--primary, #22c55e)' }} />
              <span style={{ fontWeight: 700, fontSize: 14 }}>Create New Project</span>
            </div>
            <button type="button" className="tf-icon-btn" onClick={onClose}>
              <X size={15} />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const resolvedName =
                projectNameDraft.trim() || selectedTemplateMeta?.title || 'New Project';
              onCreateProject({
                name: resolvedName,
                description: projectDescDraft.trim() || undefined,
                templateKey: projectTemplate,
              });
              onClose();
            }}
            style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 12 }}
          >
            <div>
              <label
                style={{
                  display: 'block',
                  marginBottom: 4,
                  color: 'var(--muted-foreground, #8b949e)',
                }}
              >
                Project Name
              </label>
              <input
                type="text"
                autoFocus
                value={projectNameDraft}
                onChange={(e) => setProjectNameDraft(e.target.value)}
                placeholder={selectedTemplateMeta?.title ?? 'e.g., PCBA Line B Operations'}
                className="tf-input"
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  marginBottom: 4,
                  color: 'var(--muted-foreground, #8b949e)',
                }}
              >
                Description (optional)
              </label>
              <input
                type="text"
                value={projectDescDraft}
                onChange={(e) => setProjectDescDraft(e.target.value)}
                placeholder="Facility, product family, or audit scope..."
                className="tf-input"
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  marginBottom: 6,
                  color: 'var(--muted-foreground, #8b949e)',
                }}
              >
                Starter Template
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {TEMPLATE_CATALOG.map((tpl) => {
                  const selected = projectTemplate === tpl.key;
                  return (
                    <label
                      key={tpl.key}
                      className={`tf-choice-card ${selected ? 'selected-green' : ''}`}
                    >
                      <input
                        type="radio"
                        name="projectTemplate"
                        checked={selected}
                        onChange={() => setProjectTemplate(tpl.key)}
                        style={{ accentColor: 'var(--primary, #22c55e)', marginTop: 2 }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            fontWeight: 600,
                          }}
                        >
                          <span>{tpl.title}</span>
                          <span
                            style={{
                              fontFamily: 'ui-monospace, monospace',
                              color: 'var(--muted-foreground, #8b949e)',
                              fontWeight: 500,
                            }}
                          >
                            {tpl.stepsLabel}
                          </span>
                        </div>
                        <div style={{ color: 'var(--muted-foreground, #8b949e)', marginTop: 2 }}>
                          {tpl.subtitle}
                        </div>
                      </div>
                    </label>
                  );
                })}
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
              <button type="submit" className="tf-btn tf-btn-primary">
                Create Project
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (modal.kind === 'new_process') {
    const defaultCode = `P-${String(system.processes.length + 1).padStart(2, '0')}`;
    const prelinkItem = modal.prelinkOutputId
      ? system.catalog.find((item) => item.id === modal.prelinkOutputId)
      : undefined;

    return (
      <div className="tf-overlay" onClick={onClose}>
        <div className="tf-modal" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
          <div className="tf-drawer-head">
            <span style={{ fontWeight: 700, fontSize: 14 }}>Add New Process Step</span>
            <button type="button" className="tf-icon-btn" onClick={onClose}>
              <X size={15} />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              onCreateProcess({
                code: (code || defaultCode).trim(),
                name: name.trim(),
                systemType,
                owner: owner.trim(),
                description: description.trim(),
                prelinkOutputId: modal.prelinkOutputId,
              });
              setCode('');
              setName('');
              setOwner('');
              setDescription('');
              onClose();
            }}
            style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 12 }}
          >
            {prelinkItem && (
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: 'color-mix(in srgb, var(--chart-1, #38bdf8) 14%, transparent)',
                  border: '1px solid var(--chart-1, #38bdf8)',
                }}
              >
                Auto-linking <strong>{prelinkItem.name}</strong> as the initial Input of this new
                process.
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: 10 }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: 4,
                    color: 'var(--muted-foreground, #8b949e)',
                  }}
                >
                  Code
                </label>
                <input
                  type="text"
                  value={code || defaultCode}
                  onChange={(e) => setCode(e.target.value)}
                  className="tf-input"
                  style={{ fontFamily: 'ui-monospace, monospace' }}
                />
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    marginBottom: 4,
                    color: 'var(--muted-foreground, #8b949e)',
                  }}
                >
                  System Domain
                </label>
                <select
                  value={systemType}
                  onChange={(e) => setSystemType(e.target.value)}
                  className="tf-input"
                >
                  {SYSTEM_TYPES.map((domain) => (
                    <option key={domain} value={domain}>
                      {domain}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  marginBottom: 4,
                  color: 'var(--muted-foreground, #8b949e)',
                }}
              >
                Process Name (Shell)
              </label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Heat Treatment & Stress Relief"
                className="tf-input"
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  marginBottom: 4,
                  color: 'var(--muted-foreground, #8b949e)',
                }}
              >
                Process Owner
              </label>
              <input
                type="text"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                placeholder="e.g., Production Supervisor"
                className="tf-input"
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  marginBottom: 4,
                  color: 'var(--muted-foreground, #8b949e)',
                }}
              >
                Scope / Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does this process transform?"
                className="tf-input"
              />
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
              <button type="submit" className="tf-btn tf-btn-primary">
                Create Process
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (modal.kind === 'registry') {
    const activeCategory = modal.category;
    const items = system.catalog
      .filter((item) => item.category === activeCategory)
      .sort((a, b) => a.name.localeCompare(b.name));

    return (
      <div className="tf-overlay" onClick={onClose}>
        <div className="tf-modal" onClick={(e) => e.stopPropagation()}>
          <div className="tf-drawer-head">
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>Growing Menus &amp; Shared Registry</div>
              <div style={{ fontSize: 12, color: 'var(--muted-foreground, #8b949e)' }}>
                Edits sync live across every linked Turtle Diagram &amp; Utilization Graph.
              </div>
            </div>
            <button type="button" className="tf-icon-btn" onClick={onClose}>
              <X size={15} />
            </button>
          </div>

          <div
            style={{
              padding: '10px 14px',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 6,
              borderBottom: '1px solid var(--card-border, #222a38)',
            }}
          >
            {Object.values(CATEGORY_META).map((meta) => {
              const count = system.catalog.filter((item) => item.category === meta.key).length;
              const selected = meta.key === activeCategory;
              return (
                <button
                  key={meta.key}
                  type="button"
                  onClick={() => onSwitchRegistryCategory(meta.key)}
                  className={`tf-btn ${selected ? 'tf-btn-primary' : ''}`}
                >
                  <span>{meta.shortLabel}</span>
                  <span style={{ fontFamily: 'ui-monospace, monospace', opacity: 0.85 }}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            style={{
              padding: 14,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCatalogName.trim()) return;
                onAddCatalogDirect(activeCategory, newCatalogName.trim(), newCatalogDetail.trim());
                setNewCatalogName('');
                setNewCatalogDetail('');
              }}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
                paddingBottom: 10,
                borderBottom: '1px solid var(--card-border, #222a38)',
              }}
            >
              <input
                type="text"
                required
                value={newCatalogName}
                onChange={(e) => setNewCatalogName(e.target.value)}
                placeholder={`New ${CATEGORY_META[activeCategory].shortLabel} name...`}
                className="tf-input"
                style={{ flex: '1 1 180px' }}
              />
              <input
                type="text"
                value={newCatalogDetail}
                onChange={(e) => setNewCatalogDetail(e.target.value)}
                placeholder={CATEGORY_META[activeCategory].detailPlaceholder}
                className="tf-input"
                style={{ flex: '1 1 180px' }}
              />
              <button type="submit" className="tf-btn tf-btn-primary">
                <Plus size={13} />
                <span>Add</span>
              </button>
            </form>

            {items.map((item) => {
              const usedCount = getCatalogUsage(system, item.id).total;
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 6,
                    padding: 8,
                    borderRadius: 8,
                    background: 'var(--content, #0f131b)',
                    border: '1px solid var(--card-border, #222a38)',
                  }}
                >
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) => onUpdateCatalogItem(item.id, e.target.value, item.detail)}
                    className="tf-input"
                    style={{ flex: '1 1 160px', fontWeight: 600 }}
                  />
                  <input
                    type="text"
                    value={item.detail}
                    placeholder="Notes / target / rev..."
                    onChange={(e) => onUpdateCatalogItem(item.id, item.name, e.target.value)}
                    className="tf-input"
                    style={{ flex: '1 1 160px' }}
                  />
                  <span className="tf-node-badge" style={{ fontFamily: 'ui-monospace, monospace' }}>
                    {usedCount} proc
                  </span>
                  <button
                    type="button"
                    className="tf-icon-btn"
                    style={{ color: 'var(--error, #f87171)' }}
                    onClick={() => onDeleteCatalogItem(item.id)}
                    title="Delete item"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (modal.kind === 'audit') {
    const { catalogMap, links } = analyzeSystem(system);
    const listNames = (ids: string[]) =>
      ids
        .map((id) => catalogMap[id]?.name)
        .filter(Boolean)
        .join(', ') || 'None';

    const markdown = [
      `# ${system.systemName}`,
      `Processes: ${system.processes.length} | Auto-Linked I/O Flows: ${links.length}`,
      '',
      '## Process Connections (Auto-Linked & Manual)',
      ...links.map((link) => {
        const src = system.processes.find((p) => p.id === link.sourceProcessId);
        const dst = system.processes.find((p) => p.id === link.targetProcessId);
        if (link.manual && link.targetItem) {
          return `- **${src?.code} ${src?.name}** → **${dst?.code} ${dst?.name}** via *${link.item.name}* → *${link.targetItem.name}* (manual${link.customLabel ? `: ${link.customLabel}` : ''})`;
        }
        return `- **${src?.code} ${src?.name}** → **${dst?.code} ${dst?.name}** via *${link.item.name}*`;
      }),
      '',
      '## Turtle Diagrams',
      ...system.processes.flatMap((proc) => [
        `### ${proc.code}: ${proc.name} (${proc.systemType})`,
        `- **Owner**: ${proc.owner || 'Unassigned'}`,
        `- **Activities**: ${proc.activities.map((a, idx) => `${idx + 1}) ${a}`).join(' ')}`,
        `- **Inputs**: ${listNames(proc.inputs)}`,
        `- **Outputs**: ${listNames(proc.outputs)}`,
        `- **With What (Resources)**: ${listNames(proc.resources)}`,
        `- **Who (People)**: ${listNames(proc.people)}`,
        `- **How (Methods)**: ${listNames(proc.methods)}`,
        `- **Criteria / Measures**: ${listNames(proc.criteria)}`,
        '',
      ]),
    ].join('\n');

    return (
      <div className="tf-overlay" onClick={onClose}>
        <div className="tf-modal" onClick={(e) => e.stopPropagation()}>
          <div className="tf-drawer-head">
            <span style={{ fontWeight: 700, fontSize: 14 }}>Audit &amp; SOP Markdown Export</span>
            <button type="button" className="tf-icon-btn" onClick={onClose}>
              <X size={15} />
            </button>
          </div>

          <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <textarea
              readOnly
              rows={16}
              value={markdown}
              className="tf-input"
              style={{ fontFamily: 'ui-monospace, monospace', lineHeight: 1.5 }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="tf-btn tf-btn-primary"
                onClick={() => {
                  void navigator.clipboard?.writeText(markdown);
                  onNotify('Copied Markdown report to clipboard');
                }}
              >
                <Copy size={13} />
                <span>Copy Markdown</span>
              </button>
              <button type="button" className="tf-btn" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (modal.kind === 'confirm_delete_autolink') {
    const { draft } = modal;
    const srcProc = system.processes.find((p) => p.id === draft.sourceProcessId);
    const dstProc = system.processes.find((p) => p.id === draft.targetProcessId);
    const otherConsumers = system.processes.filter(
      (p) => p.id !== draft.targetProcessId && p.inputs.includes(draft.itemId),
    );

    return (
      <div className="tf-overlay" onClick={onClose}>
        <div
          className="tf-modal"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="tf-autolink-warn-title"
          style={{ maxWidth: 490 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="tf-drawer-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={16} style={{ color: '#f59e0b', flexShrink: 0 }} />
              <span id="tf-autolink-warn-title" style={{ fontWeight: 700, fontSize: 14 }}>
                Delete Auto-Linked Connection?
              </span>
            </div>
            <button type="button" className="tf-icon-btn" onClick={onClose}>
              <X size={15} />
            </button>
          </div>

          <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 12 }}>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: 'color-mix(in srgb, #f59e0b 12%, var(--content, #0f131b))',
                border: '1px solid color-mix(in srgb, #f59e0b 45%, var(--border, #262e3d))',
                lineHeight: 1.45,
                color: 'var(--foreground, #e6edf3)',
              }}
            >
              <strong style={{ color: '#fbbf24' }}>Warning:</strong>{' '}
              <strong>&ldquo;{draft.itemName}&rdquo;</strong> is automatically linked because{' '}
              <strong style={{ color: '#4ade80' }}>
                {srcProc ? `${srcProc.code} (${srcProc.name})` : 'Source process'}
              </strong>{' '}
              produces it as an Output and{' '}
              <strong style={{ color: '#38bdf8' }}>
                {dstProc ? `${dstProc.code} (${dstProc.name})` : 'Target process'}
              </strong>{' '}
              consumes it as an Input.
              {otherConsumers.length > 0 && (
                <div style={{ marginTop: 6, color: 'var(--muted-foreground, #8b949e)' }}>
                  Note: Removing the Output from {srcProc?.code} will also unlink{' '}
                  {otherConsumers.map((p) => p.code).join(', ')}.
                </div>
              )}
            </div>

            <div style={{ color: 'var(--muted-foreground, #8b949e)', lineHeight: 1.4 }}>
              Choose how you want to remove this auto-linked connection (you can Undo anytime with{' '}
              <code>Ctrl/Cmd+Z</code>):
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="tf-btn tf-btn-warn"
                style={{ justifyContent: 'space-between', padding: '9px 12px' }}
                onClick={() => {
                  onConfirmDeleteAutoLink(draft, 'target_input');
                  onClose();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <Trash2 size={13} />
                  <span>
                    Remove Input from <strong>{dstProc?.code ?? 'Target'}</strong>
                  </span>
                </span>
                <span style={{ fontSize: 11, opacity: 0.85 }}>Recommended</span>
              </button>

              <button
                type="button"
                className="tf-btn"
                style={{
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderColor: 'color-mix(in srgb, #ef4444 45%, var(--border, #262e3d))',
                  color: '#fca5a5',
                }}
                onClick={() => {
                  onConfirmDeleteAutoLink(draft, 'source_output');
                  onClose();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <Trash2 size={13} />
                  <span>
                    Remove Output from <strong>{srcProc?.code ?? 'Source'}</strong>
                  </span>
                </span>
                <span style={{ fontSize: 11, opacity: 0.8 }}>
                  {otherConsumers.length > 0
                    ? `Also unlinks ${otherConsumers.length} other`
                    : 'Unlinks output'}
                </span>
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
              <button type="button" className="tf-btn" onClick={onClose}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (modal.kind === 'confirm_delete_process') {
    const proc = system.processes.find((p) => p.id === modal.processId);
    if (!proc) return null;

    const connectedLinks = analyzeSystem(system).links.filter(
      (link) => link.sourceProcessId === proc.id || link.targetProcessId === proc.id,
    ).length;

    return (
      <div className="tf-overlay" onClick={onClose}>
        <div
          className="tf-modal"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="tf-delete-process-title"
          style={{ maxWidth: 460 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="tf-drawer-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={16} style={{ color: '#f87171', flexShrink: 0 }} />
              <span id="tf-delete-process-title" style={{ fontWeight: 700, fontSize: 14 }}>
                Delete Process Element?
              </span>
            </div>
            <button type="button" className="tf-icon-btn" onClick={onClose}>
              <X size={15} />
            </button>
          </div>

          <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 12 }}>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: 'color-mix(in srgb, #ef4444 12%, var(--content, #0f131b))',
                border: '1px solid color-mix(in srgb, #ef4444 45%, var(--border, #262e3d))',
                lineHeight: 1.45,
                color: 'var(--foreground, #e6edf3)',
              }}
            >
              You are about to remove{' '}
              <strong style={{ color: '#fca5a5' }}>
                {proc.code} — {proc.name}
              </strong>{' '}
              from this project.
              <div style={{ marginTop: 6, color: 'var(--muted-foreground, #8b949e)' }}>
                Includes{' '}
                <strong>
                  {proc.activities.length} {proc.activities.length === 1 ? 'step' : 'steps'}
                </strong>
                ,{' '}
                <strong>
                  {proc.inputs.length} {proc.inputs.length === 1 ? 'input' : 'inputs'}
                </strong>
                ,{' '}
                <strong>
                  {proc.outputs.length} {proc.outputs.length === 1 ? 'output' : 'outputs'}
                </strong>
                , and{' '}
                <strong>
                  {connectedLinks} connected {connectedLinks === 1 ? 'link' : 'links'}
                </strong>
                .
              </div>
            </div>

            <div style={{ color: 'var(--muted-foreground, #8b949e)', lineHeight: 1.4 }}>
              Shared items remain in the Registry, and you can restore this process anytime with{' '}
              <code>Ctrl/Cmd+Z</code> Undo.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button type="button" className="tf-btn" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="tf-btn tf-btn-danger"
                style={{
                  background: 'color-mix(in srgb, #ef4444 18%, var(--content, #10151e))',
                  borderColor: 'color-mix(in srgb, #ef4444 55%, var(--border, #262e3d))',
                  fontWeight: 600,
                }}
                onClick={() => {
                  onConfirmDeleteProcess(proc.id);
                  onClose();
                }}
              >
                <Trash2 size={13} />
                <span>Delete Process</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="tf-overlay" onClick={onClose}>
      <div className="tf-modal" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div className="tf-drawer-head">
          <span style={{ fontWeight: 700, fontSize: 14 }}>Rename Process System</span>
          <button type="button" className="tf-icon-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (systemNameDraft.trim()) {
              onRenameSystem(systemNameDraft.trim());
            }
            onClose();
          }}
          style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <input
            type="text"
            autoFocus
            value={systemNameDraft}
            onChange={(e) => setSystemNameDraft(e.target.value)}
            className="tf-input"
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="tf-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="tf-btn tf-btn-primary">
              Save Name
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
