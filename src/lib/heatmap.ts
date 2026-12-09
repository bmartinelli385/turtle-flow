import { analyzeSystem, getCatalogUsage } from './graph';
import type { ProcessStep, ProcessSystem, TurtleLegField } from '../types/turtle';

export interface HeatColor {
  hex: string;
  r: number;
  g: number;
  b: number;
  tier: 'Cold' | 'Cool' | 'Moderate' | 'Warm' | 'Hot';
  rgba: (alpha: number) => string;
}

export interface HeatAuraMetrics {
  /** Number of relationships determining heat color (blue -> cyan -> green -> yellow -> red) */
  relationships: number;
  /** Overall number of items determining aura size */
  itemCount: number;
  /** Normalized temperature in [0, 1] */
  heatRatio: number;
  /** Normalized aura size in [0, 1] */
  sizeRatio: number;
  /** Interpolated heat color */
  color: HeatColor;
  /** Outer glow blur radius in px */
  outerBlurPx: number;
  /** Outer glow spread radius in px */
  outerSpreadPx: number;
  /** Inner glow blur radius in px */
  innerBlurPx: number;
  /** Inner glow spread radius in px */
  innerSpreadPx: number;
  /** Ready-to-use CSS box-shadow string for the aura */
  boxShadow: string;
}

interface RgbStop {
  t: number;
  r: number;
  g: number;
  b: number;
}

// Blue -> Cyan -> Green -> Yellow -> Red
const HEAT_STOPS: readonly RgbStop[] = [
  { t: 0.0, r: 59, g: 130, b: 246 }, // Blue (#3b82f6)
  { t: 0.25, r: 6, g: 182, b: 212 }, // Cyan (#06b6d4)
  { t: 0.5, r: 34, g: 197, b: 94 }, // Green (#22c55e)
  { t: 0.75, r: 234, g: 179, b: 8 }, // Yellow (#eab308)
  { t: 1.0, r: 239, g: 68, b: 68 }, // Red (#ef4444)
];

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function toHex(n: number): string {
  return Math.round(n).toString(16).padStart(2, '0');
}

export function interpolateHeatColor(ratio: number): HeatColor {
  const t = clamp01(ratio);

  let lower = HEAT_STOPS[0];
  let upper = HEAT_STOPS[HEAT_STOPS.length - 1];
  for (let i = 0; i < HEAT_STOPS.length - 1; i++) {
    if (t >= HEAT_STOPS[i].t && t <= HEAT_STOPS[i + 1].t) {
      lower = HEAT_STOPS[i];
      upper = HEAT_STOPS[i + 1];
      break;
    }
  }

  const span = upper.t - lower.t || 1;
  const localT = (t - lower.t) / span;
  const r = Math.round(lower.r + (upper.r - lower.r) * localT);
  const g = Math.round(lower.g + (upper.g - lower.g) * localT);
  const b = Math.round(lower.b + (upper.b - lower.b) * localT);
  const hex = `#${toHex(r)}${toHex(g)}${toHex(b)}`;

  const tier: HeatColor['tier'] =
    t < 0.2 ? 'Cold' : t < 0.4 ? 'Cool' : t < 0.6 ? 'Moderate' : t < 0.8 ? 'Warm' : 'Hot';

  return {
    hex,
    r,
    g,
    b,
    tier,
    rgba: (alpha: number) => `rgba(${r}, ${g}, ${b}, ${alpha})`,
  };
}

function buildAuraMetrics(
  relationships: number,
  itemCount: number,
  minRel: number,
  maxRel: number,
  minItems: number,
  maxItems: number,
): HeatAuraMetrics {
  const heatRatio =
    maxRel <= 0
      ? 0
      : maxRel === minRel
        ? 0.5
        : clamp01((relationships - minRel) / (maxRel - minRel));

  const sizeRatio =
    itemCount <= 0
      ? 0
      : maxItems === minItems
        ? 0.5
        : clamp01((itemCount - minItems) / (maxItems - minItems));

  const color = interpolateHeatColor(heatRatio);

  // Aura size scales clearly with overall item count
  const innerBlurPx = Math.round(6 + sizeRatio * 14);
  const innerSpreadPx = Math.round(1 + sizeRatio * 5);
  const outerBlurPx = Math.round(16 + sizeRatio * 38);
  const outerSpreadPx = Math.round(3 + sizeRatio * 18);

  const boxShadow = [
    `0 0 0 ${Math.max(1, Math.round(1 + sizeRatio * 1.5))}px ${color.rgba(0.85)}`,
    `0 0 ${innerBlurPx}px ${innerSpreadPx}px ${color.rgba(0.45)}`,
    `0 0 ${outerBlurPx}px ${outerSpreadPx}px ${color.rgba(0.28)}`,
  ].join(', ');

  return {
    relationships,
    itemCount,
    heatRatio,
    sizeRatio,
    color,
    outerBlurPx,
    outerSpreadPx,
    innerBlurPx,
    innerSpreadPx,
    boxShadow,
  };
}

export interface SystemHeatmap {
  byProcessId: Record<string, HeatAuraMetrics>;
  byCatalogItemId: Record<string, HeatAuraMetrics>;
}

/**
 * Computes heatmap metrics for every process and every catalog element in the system:
 * - Color temperature (blue -> cyan -> green -> yellow -> red) is driven by relationship count.
 * - Aura size (glow spread & blur) is driven by overall item count.
 */
export function computeSystemHeatmap(system: ProcessSystem): SystemHeatmap {
  const { links } = analyzeSystem(system);

  // 1. Precompute catalog usage counts once
  const usageCountByItem = new Map<string, number>();
  const ioLinksByItem = new Map<string, number>();

  for (const link of links) {
    ioLinksByItem.set(link.item.id, (ioLinksByItem.get(link.item.id) ?? 0) + 1);
  }
  for (const item of system.catalog) {
    usageCountByItem.set(item.id, getCatalogUsage(system, item.id).total);
  }

  // 2. Process metrics
  const rawProcessStats = system.processes.map((proc) => {
    const ioRelationships = links.filter(
      (link) => link.sourceProcessId === proc.id || link.targetProcessId === proc.id,
    ).length;

    const nonIoIds = [...proc.resources, ...proc.people, ...proc.methods, ...proc.criteria];
    let sharedLegRelationships = 0;
    for (const itemId of nonIoIds) {
      const total = usageCountByItem.get(itemId) ?? 0;
      if (total > 1) {
        sharedLegRelationships += total - 1;
      }
    }

    const relationships = ioRelationships + sharedLegRelationships;
    const itemCount =
      proc.inputs.length +
      proc.outputs.length +
      proc.resources.length +
      proc.people.length +
      proc.methods.length +
      proc.criteria.length +
      proc.activities.length;

    return { id: proc.id, relationships, itemCount };
  });

  const procRels = rawProcessStats.map((s) => s.relationships);
  const procItems = rawProcessStats.map((s) => s.itemCount);
  const minProcRel = procRels.length ? Math.min(...procRels) : 0;
  const maxProcRel = procRels.length ? Math.max(...procRels) : 0;
  const minProcItems = procItems.length ? Math.min(...procItems) : 0;
  const maxProcItems = procItems.length ? Math.max(...procItems) : 0;

  const byProcessId: Record<string, HeatAuraMetrics> = {};
  for (const stat of rawProcessStats) {
    byProcessId[stat.id] = buildAuraMetrics(
      stat.relationships,
      stat.itemCount,
      minProcRel,
      maxProcRel,
      minProcItems,
      maxProcItems,
    );
  }

  // 3. Catalog element metrics (for Utilization Hub nodes & sidebar)
  const rawItemStats = system.catalog.map((item) => {
    const usage = getCatalogUsage(system, item.id);
    const ioFlowLinks = ioLinksByItem.get(item.id) ?? 0;

    // Relationships: number of processes connected + induced I/O handoff links
    const relationships = item.category === 'io' ? usage.total + ioFlowLinks : usage.total;

    // Overall item footprint: total touchpoints & attached process items across linked processes
    const linkedProcessItems = usage.processes.reduce(
      (sum, proc) =>
        sum +
        proc.inputs.length +
        proc.outputs.length +
        proc.resources.length +
        proc.people.length +
        proc.methods.length +
        proc.criteria.length,
      0,
    );
    const itemCount = usage.total === 0 ? 0 : usage.total + Math.round(linkedProcessItems / 4);

    return { id: item.id, relationships, itemCount };
  });

  const itemRels = rawItemStats.map((s) => s.relationships);
  const itemCounts = rawItemStats.map((s) => s.itemCount);
  const minItemRel = itemRels.length ? Math.min(...itemRels) : 0;
  const maxItemRel = itemRels.length ? Math.max(...itemRels) : 0;
  const minItemCount = itemCounts.length ? Math.min(...itemCounts) : 0;
  const maxItemCount = itemCounts.length ? Math.max(...itemCounts) : 0;

  const byCatalogItemId: Record<string, HeatAuraMetrics> = {};
  for (const stat of rawItemStats) {
    byCatalogItemId[stat.id] = buildAuraMetrics(
      stat.relationships,
      stat.itemCount,
      minItemRel,
      maxItemRel,
      minItemCount,
      maxItemCount,
    );
  }

  return { byProcessId, byCatalogItemId };
}

/**
 * Computes heatmap metrics for each of the 6 Turtle Diagram leg boxes around a process shell:
 * - Relationships: cross-process links originating from items inside that box.
 * - Item count: number of items assigned to that box.
 */
export function computeTurtleBoxHeatmaps(
  system: ProcessSystem,
  process: ProcessStep,
): Record<TurtleLegField, HeatAuraMetrics> {
  const { producersByItem, consumersByItem, links } = analyzeSystem(system);
  const manualLinks = links.filter((link) => link.manual);
  const fields: TurtleLegField[] = [
    'inputs',
    'outputs',
    'resources',
    'people',
    'methods',
    'criteria',
  ];

  const rawStats = fields.map((field) => {
    const ids = process[field];
    let relationships = 0;

    for (const itemId of ids) {
      if (field === 'inputs') {
        const autoUpstream = (producersByItem.get(itemId) ?? []).filter(
          (p) => p.id !== process.id,
        ).length;
        const manualUpstream = manualLinks.filter(
          (l) => l.targetProcessId === process.id && l.targetItem?.id === itemId,
        ).length;
        relationships += autoUpstream + manualUpstream;
      } else if (field === 'outputs') {
        const autoDownstream = (consumersByItem.get(itemId) ?? []).filter(
          (p) => p.id !== process.id,
        ).length;
        const manualDownstream = manualLinks.filter(
          (l) => l.sourceProcessId === process.id && l.item.id === itemId,
        ).length;
        relationships += autoDownstream + manualDownstream;
      } else {
        const usage = getCatalogUsage(system, itemId).total;
        relationships += Math.max(0, usage - 1);
      }
    }

    return { field, relationships, itemCount: ids.length };
  });

  const rels = rawStats.map((s) => s.relationships);
  const counts = rawStats.map((s) => s.itemCount);
  const minRel = Math.min(...rels);
  const maxRel = Math.max(...rels);
  const minCount = Math.min(...counts);
  const maxCount = Math.max(...counts);

  const result = {} as Record<TurtleLegField, HeatAuraMetrics>;
  for (const stat of rawStats) {
    result[stat.field] = buildAuraMetrics(
      stat.relationships,
      stat.itemCount,
      minRel,
      maxRel,
      minCount,
      maxCount,
    );
  }

  return result;
}
