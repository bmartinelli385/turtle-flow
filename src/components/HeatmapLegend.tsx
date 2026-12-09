import { Flame } from 'lucide-react';

interface HeatmapLegendProps {
  compact?: boolean;
}

export function HeatmapLegend({ compact = false }: HeatmapLegendProps) {
  return (
    <div className={`tf-heatmap-legend ${compact ? 'compact' : ''}`} aria-label="Heatmap legend">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
        <Flame size={13} style={{ color: '#f97316', flexShrink: 0 }} />
        <span>Heatmap</span>
      </div>

      <div className="tf-heatmap-legend-group">
        <span className="tf-heatmap-legend-label">Relationships</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ color: '#60a5fa', fontSize: 11, fontWeight: 600 }}>Low</span>
          <div className="tf-heatmap-gradient-bar" />
          <span style={{ color: '#f87171', fontSize: 11, fontWeight: 600 }}>High</span>
        </div>
      </div>

      <div className="tf-heatmap-legend-sep" />

      <div className="tf-heatmap-legend-group">
        <span className="tf-heatmap-legend-label">Items → Aura</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            title="Few items (smaller aura)"
            style={{
              width: 8,
              height: 8,
              borderRadius: 99,
              background: '#22c55e',
              boxShadow: '0 0 6px 1px rgba(34, 197, 94, 0.6)',
              display: 'inline-block',
            }}
          />
          <span
            title="Moderate items"
            style={{
              width: 10,
              height: 10,
              borderRadius: 99,
              background: '#eab308',
              boxShadow: '0 0 10px 3px rgba(234, 179, 8, 0.65)',
              display: 'inline-block',
            }}
          />
          <span
            title="Many items (larger aura)"
            style={{
              width: 12,
              height: 12,
              borderRadius: 99,
              background: '#ef4444',
              boxShadow: '0 0 14px 5px rgba(239, 68, 68, 0.7)',
              display: 'inline-block',
            }}
          />
        </div>
      </div>
    </div>
  );
}
