import { useEffect, useRef, useState } from 'react';
import { Network, Search, Workflow, X } from 'lucide-react';
import { getCatalogUsage } from '../lib/graph';
import { CATEGORY_META, type ProcessSystem } from '../types/turtle';

interface QuickSearchModalProps {
  open: boolean;
  system: ProcessSystem;
  onClose: () => void;
  onSelectProcess: (processId: string) => void;
  onJumpUtilization: (itemId: string) => void;
}

export function QuickSearchModal({
  open,
  system,
  onClose,
  onSelectProcess,
  onJumpUtilization,
}: QuickSearchModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;

  const normalized = query.trim().toLowerCase();
  const matchedProcesses = system.processes.filter(
    (proc) =>
      !normalized ||
      proc.name.toLowerCase().includes(normalized) ||
      proc.code.toLowerCase().includes(normalized),
  );
  const matchedCatalog = system.catalog
    .filter(
      (item) =>
        !normalized ||
        item.name.toLowerCase().includes(normalized) ||
        item.detail.toLowerCase().includes(normalized),
    )
    .slice(0, 14);

  return (
    <div className="tf-overlay" onClick={onClose}>
      <div className="tf-modal" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 14px',
            borderBottom: '1px solid var(--card-border, #222a38)',
          }}
        >
          <Search size={15} style={{ color: 'var(--muted-foreground, #8b949e)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
            }}
            placeholder="Jump to process, person, resource, method, KPI, or I/O..."
            style={{
              flex: 1,
              border: 'none',
              background: 'transparent',
              outline: 'none',
              fontSize: 13,
              color: 'var(--foreground, #e6edf3)',
            }}
          />
          <button type="button" className="tf-icon-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div
          style={{
            overflowY: 'auto',
            padding: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            maxHeight: 420,
          }}
        >
          {matchedProcesses.length > 0 && (
            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: 'var(--muted-foreground, #8b949e)',
                  padding: '4px 8px',
                }}
              >
                Processes (Flow Mode)
              </div>
              {matchedProcesses.map((proc) => (
                <button
                  key={proc.id}
                  type="button"
                  className="tf-combo-item"
                  onClick={() => {
                    onSelectProcess(proc.id);
                    onClose();
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Workflow size={14} style={{ color: 'var(--primary, #22c55e)' }} />
                    <span className="tf-node-code">{proc.code}</span>
                    <span>{proc.name}</span>
                  </span>
                  <span style={{ color: 'var(--muted-foreground, #8b949e)' }}>
                    {proc.systemType}
                  </span>
                </button>
              ))}
            </div>
          )}

          {matchedCatalog.length > 0 && (
            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: 'var(--muted-foreground, #8b949e)',
                  padding: '4px 8px',
                }}
              >
                Registry Items (Open in Utilization Mode)
              </div>
              {matchedCatalog.map((item) => {
                const meta = CATEGORY_META[item.category];
                const usageCount = getCatalogUsage(system, item.id).total;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="tf-combo-item"
                    onClick={() => {
                      onJumpUtilization(item.id);
                      onClose();
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        minWidth: 0,
                      }}
                    >
                      <Network size={13} style={{ color: meta.colorExpr, flexShrink: 0 }} />
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.name}
                      </span>
                    </span>
                    <span
                      style={{
                        fontFamily: 'ui-monospace, monospace',
                        color: 'var(--muted-foreground, #8b949e)',
                        flexShrink: 0,
                      }}
                    >
                      {meta.shortLabel} · {usageCount}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {matchedProcesses.length === 0 && matchedCatalog.length === 0 && (
            <div
              style={{
                padding: 20,
                textAlign: 'center',
                fontSize: 12,
                color: 'var(--muted-foreground, #8b949e)',
              }}
            >
              No matching processes or registry items.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
