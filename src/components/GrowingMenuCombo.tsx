import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { analyzeSystem, getCatalogUsage } from '../lib/graph';
import {
  CATEGORY_META,
  fieldToCategory,
  type ProcessStep,
  type ProcessSystem,
  type TurtleLegField,
} from '../types/turtle';

interface GrowingMenuComboProps {
  system: ProcessSystem;
  process: ProcessStep;
  field: TurtleLegField;
  onAddOrLink: (processId: string, field: TurtleLegField, name: string, existingItemId?: string) => void;
}

export function GrowingMenuCombo({
  system,
  process,
  field,
  onAddOrLink,
}: GrowingMenuComboProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const category = fieldToCategory(field);
  const assignedIds = new Set(process[field]);
  const normalizedQuery = query.trim().toLowerCase();
  const { producersByItem, consumersByItem } = analyzeSystem(system);

  const candidates = system.catalog
    .filter((item) => item.category === category && !assignedIds.has(item.id))
    .filter(
      (item) =>
        !normalizedQuery ||
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.detail.toLowerCase().includes(normalizedQuery),
    );

  if (category === 'io') {
    candidates.sort((a, b) => {
      const aLinks =
        field === 'inputs'
          ? (producersByItem.get(a.id) ?? []).filter((p) => p.id !== process.id).length
          : (consumersByItem.get(a.id) ?? []).filter((p) => p.id !== process.id).length;
      const bLinks =
        field === 'inputs'
          ? (producersByItem.get(b.id) ?? []).filter((p) => p.id !== process.id).length
          : (consumersByItem.get(b.id) ?? []).filter((p) => p.id !== process.id).length;
      return bLinks - aLinks || a.name.localeCompare(b.name);
    });
  } else {
    candidates.sort((a, b) => a.name.localeCompare(b.name));
  }

  const exactMatchExists = system.catalog.some(
    (item) => item.category === category && item.name.toLowerCase() === normalizedQuery,
  );

  const placeholder =
    field === 'inputs'
      ? 'Select from menu or type new input...'
      : field === 'outputs'
        ? 'Select from menu or type new output...'
        : CATEGORY_META[category].placeholder;

  const commit = (name: string, existingId?: string) => {
    onAddOrLink(process.id, field, name, existingId);
    setQuery('');
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="tf-combo">
      <input
        type="text"
        value={query}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && query.trim()) {
            e.preventDefault();
            commit(query);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className="tf-input"
      />

      {open && (
        <div className="tf-combo-menu">
          {normalizedQuery && !exactMatchExists && (
            <button
              type="button"
              className="tf-combo-item"
              style={{
                borderBottom: '1px solid var(--card-border, #222a38)',
                color: 'var(--primary, #22c55e)',
                fontWeight: 600,
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                commit(query);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Plus size={13} />
                Create &amp; add &ldquo;{query.trim()}&rdquo;
              </span>
              <span style={{ color: 'var(--muted-foreground, #8b949e)', fontWeight: 400 }}>
                New
              </span>
            </button>
          )}

          {candidates.length === 0 ? (
            <div style={{ padding: '8px', fontSize: 12, color: 'var(--muted-foreground, #8b949e)' }}>
              {normalizedQuery
                ? 'Press Enter to create this item in the growing menu.'
                : 'All existing items assigned. Type to add a new one.'}
            </div>
          ) : (
            candidates.map((item) => {
              let hint: string | null = null;
              let hintColor = 'var(--muted-foreground, #8b949e)';

              if (category === 'io') {
                if (field === 'inputs') {
                  const upstream = (producersByItem.get(item.id) ?? []).filter(
                    (p) => p.id !== process.id,
                  );
                  if (upstream.length > 0) {
                    hint = `Auto-links ← ${upstream.map((p) => p.code).join(', ')}`;
                    hintColor = 'var(--success, #4ade80)';
                  }
                } else {
                  const downstream = (consumersByItem.get(item.id) ?? []).filter(
                    (p) => p.id !== process.id,
                  );
                  if (downstream.length > 0) {
                    hint = `Auto-links → ${downstream.map((p) => p.code).join(', ')}`;
                    hintColor = 'var(--success, #4ade80)';
                  }
                }
              } else {
                const count = getCatalogUsage(system, item.id).total;
                if (count > 0) {
                  hint = `${count} proc`;
                }
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  className="tf-combo-item"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commit('', item.id);
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.name}
                  </span>
                  {hint && (
                    <span
                      style={{
                        fontFamily: 'ui-monospace, monospace',
                        fontSize: 12,
                        color: hintColor,
                        flexShrink: 0,
                      }}
                    >
                      {hint}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
