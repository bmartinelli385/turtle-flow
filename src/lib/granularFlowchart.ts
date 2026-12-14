import type { Node } from '@xyflow/react';
import {
  analyzeSystem,
  MANUAL_LINK_COLOR,
  type TurtleEdge,
} from './graph';
import {
  CATEGORY_META,
  type AutoLinkDeleteDraft,
  type CatalogItem,
  type FlowchartOrientation,
  type GranularStageNodeData,
  type GranularStepNodeData,
  type GranularStepShape,
  type ProcessLink,
  type ProcessStep,
  type ProcessSystem,
} from '../types/turtle';

export const GRANULAR_STAGE_NODE_TYPE = 'granularStage' as const;
export const GRANULAR_STEP_NODE_TYPE = 'granularStep' as const;

export const GRANULAR_STEP_IN_HANDLE = 'step-in' as const;
export const GRANULAR_STEP_OUT_HANDLE = 'step-out' as const;
export const GRANULAR_HANDOFF_IN_HANDLE = 'handoff-in' as const;
export const GRANULAR_HANDOFF_OUT_HANDLE = 'handoff-out' as const;

export type GranularStageNode = Node<GranularStageNodeData, typeof GRANULAR_STAGE_NODE_TYPE>;
export type GranularStepNode = Node<GranularStepNodeData, typeof GRANULAR_STEP_NODE_TYPE>;
export type GranularFlowchartNode = GranularStageNode | GranularStepNode;
export type GranularFlowchartEdge = TurtleEdge;

export interface GranularFlowchartCallbacks {
  onAddStep: (processId: string) => void;
  onEditText: (processId: string, stepIndex: number, nextText: string) => void;
  onInsertAfter: (processId: string, afterIndex: number) => void;
  onMoveStep: (processId: string, stepIndex: number, direction: -1 | 1) => void;
  onDeleteStep: (processId: string, stepIndex: number) => void;
  onSelectStep: (stepKey: string, processId: string) => void;
  onSelectStage: (processId: string) => void;
  onOpenTurtle: (processId: string) => void;
  onDeleteProcess?: (processId: string) => void;
  onDeleteManualLink?: (manualLinkId: string) => void;
  onRequestDeleteAutoLink?: (draft: AutoLinkDeleteDraft) => void;
  onHoverEdge?: (edgeId: string | null) => void;
}

export interface GranularFlowchartResult {
  nodes: GranularFlowchartNode[];
  edges: GranularFlowchartEdge[];
  stageOrder: ProcessStep[];
}

export const GRANULAR_LAYOUT = {
  startX: 48,
  startY: 48,
  stepWidth: 276,
  stepMinHeight: 112,
  minStageHeaderWidth: 276,
  stageHeaderHeight: 54,
  stageHeaderHeightLR: 76,
  stageHeaderHeightTB: 54,
  stageHeaderGap: 18,
  stepGapX: 48,
  stepGapY: 42,
  lrStageGapX: 136,
  lrStageGapY: 88,
  tbStageGapX: 112,
  tbStageGapY: 112,
} as const;

const DECISION_KEYWORD_REGEX =
  /\b(gate|check|checks|checking|verify|verifying|verification|re-verification|inspect|inspecting|inspection|validate|validating|validation|sampling|audit|auditing|pass|hold|qc|iqc|test|testing|rose|fai|mrb|flag|flagging|quarantine|ncr)\b|\?/i;

export function granularStepKey(processId: string, stepIndex: number): string {
  return `${processId}::${stepIndex}`;
}

export function parseGranularStepKey(
  stepKey: string | null,
): { processId: string; stepIndex: number } | null {
  if (!stepKey) return null;
  const sep = stepKey.lastIndexOf('::');
  if (sep <= 0) return null;
  const processId = stepKey.slice(0, sep);
  const stepIndex = Number.parseInt(stepKey.slice(sep + 2), 10);
  if (Number.isNaN(stepIndex)) return null;
  return { processId, stepIndex };
}

export function granularStageNodeId(processId: string): string {
  return `gf-stage::${processId}`;
}

export function granularStepNodeId(processId: string, stepIndex: number): string {
  return `gf-step::${processId}::${stepIndex}`;
}

export function granularEmptyStepNodeId(processId: string): string {
  return `gf-empty::${processId}`;
}

export function extractProcessIdFromGranularNodeId(nodeId: string): string | null {
  if (nodeId.startsWith('gf-stage::')) {
    return nodeId.slice('gf-stage::'.length);
  }
  if (nodeId.startsWith('gf-empty::')) {
    return nodeId.slice('gf-empty::'.length);
  }
  if (nodeId.startsWith('gf-step::')) {
    const rest = nodeId.slice('gf-step::'.length);
    const sep = rest.lastIndexOf('::');
    return sep === -1 ? rest : rest.slice(0, sep);
  }
  return null;
}

export function getDomainAccentColor(systemType: string): string {
  const normalized = systemType.trim().toLowerCase();
  if (normalized.includes('manufacturing')) return '#38bdf8';
  if (normalized.includes('business')) return '#a78bfa';
  if (normalized.includes('quality') || normalized.includes('qa')) return '#34d399';
  if (normalized.includes('support')) return '#f59e0b';
  return '#22d3ee';
}

export function classifyStepShape(
  text: string,
  isFirstOverall: boolean,
  isLastOverall: boolean,
  isFirstInStage: boolean,
  isLastInStage: boolean,
): GranularStepShape {
  if (DECISION_KEYWORD_REGEX.test(text)) {
    return 'decision';
  }
  if (isFirstOverall && isFirstInStage) {
    return 'start';
  }
  if (isLastOverall && isLastInStage) {
    return 'end';
  }
  return 'process';
}

function estimateStepHeight(text: string, shape: GranularStepShape): number {
  const charCount = Math.max(1, text.trim().length);
  const charsPerLine = shape === 'decision' ? 28 : 32;
  const lines = Math.max(2, Math.ceil(charCount / charsPerLine));
  const chromeHeight = shape === 'decision' ? 66 : 58;
  return Math.max(GRANULAR_LAYOUT.stepMinHeight, chromeHeight + lines * 18);
}

interface StageGraphTopology {
  stageOrder: ProcessStep[];
  inEdgesByStage: Map<string, Set<string>>;
  outEdgesByStage: Map<string, Set<string>>;
  autoOutEdgesByStage: Map<string, Set<string>>;
  layerByStage: Map<string, number>;
}

function computeStageTopology(
  visibleProcesses: ProcessStep[],
  visibleLinks: ProcessLink[],
): StageGraphTopology {
  const processById = new Map(visibleProcesses.map((p) => [p.id, p]));
  const originalOrder = new Map(visibleProcesses.map((p, idx) => [p.id, idx]));

  const inEdgesByStage = new Map<string, Set<string>>();
  const outEdgesByStage = new Map<string, Set<string>>();
  const autoOutEdgesByStage = new Map<string, Set<string>>();

  for (const p of visibleProcesses) {
    inEdgesByStage.set(p.id, new Set());
    outEdgesByStage.set(p.id, new Set());
    autoOutEdgesByStage.set(p.id, new Set());
  }

  for (const link of visibleLinks) {
    if (link.sourceProcessId === link.targetProcessId) continue;
    if (!processById.has(link.sourceProcessId) || !processById.has(link.targetProcessId)) continue;
    outEdgesByStage.get(link.sourceProcessId)!.add(link.targetProcessId);
    inEdgesByStage.get(link.targetProcessId)!.add(link.sourceProcessId);
    if (!link.manual) {
      autoOutEdgesByStage.get(link.sourceProcessId)!.add(link.targetProcessId);
    }
  }

  // Kahn's topological sort with deterministic original-order tie-breaking and cycle recovery
  const remainingInDegree = new Map<string, number>();
  for (const p of visibleProcesses) {
    remainingInDegree.set(p.id, inEdgesByStage.get(p.id)!.size);
  }

  const visited = new Set<string>();
  const stageOrder: ProcessStep[] = [];

  const pickNextZeroInDegree = (): string | null => {
    let bestId: string | null = null;
    let bestOrder = Number.POSITIVE_INFINITY;
    for (const p of visibleProcesses) {
      if (visited.has(p.id)) continue;
      if ((remainingInDegree.get(p.id) ?? 0) === 0) {
        const order = originalOrder.get(p.id) ?? Number.POSITIVE_INFINITY;
        if (order < bestOrder) {
          bestOrder = order;
          bestId = p.id;
        }
      }
    }
    return bestId;
  };

  const pickCycleBreaker = (): string | null => {
    let bestId: string | null = null;
    let bestDeg = Number.POSITIVE_INFINITY;
    let bestOrder = Number.POSITIVE_INFINITY;
    for (const p of visibleProcesses) {
      if (visited.has(p.id)) continue;
      const deg = remainingInDegree.get(p.id) ?? 0;
      const order = originalOrder.get(p.id) ?? Number.POSITIVE_INFINITY;
      if (deg < bestDeg || (deg === bestDeg && order < bestOrder)) {
        bestDeg = deg;
        bestOrder = order;
        bestId = p.id;
      }
    }
    return bestId;
  };

  while (stageOrder.length < visibleProcesses.length) {
    const nextId = pickNextZeroInDegree() ?? pickCycleBreaker();
    if (!nextId) break;
    visited.add(nextId);
    const proc = processById.get(nextId);
    if (proc) stageOrder.push(proc);

    for (const targetId of outEdgesByStage.get(nextId) ?? []) {
      if (!visited.has(targetId)) {
        remainingInDegree.set(targetId, Math.max(0, (remainingInDegree.get(targetId) ?? 0) - 1));
      }
    }
  }

  // Longest-path DAG layer assignment (using only forward edges wrt stageOrder)
  const topoIndex = new Map(stageOrder.map((p, idx) => [p.id, idx]));
  const layerByStage = new Map<string, number>();

  for (const proc of stageOrder) {
    const myIdx = topoIndex.get(proc.id) ?? 0;
    let depth = 0;
    for (const srcId of inEdgesByStage.get(proc.id) ?? []) {
      const srcIdx = topoIndex.get(srcId);
      if (srcIdx !== undefined && srcIdx < myIdx) {
        depth = Math.max(depth, (layerByStage.get(srcId) ?? 0) + 1);
      }
    }
    layerByStage.set(proc.id, depth);
  }

  return {
    stageOrder,
    inEdgesByStage,
    outEdgesByStage,
    autoOutEdgesByStage,
    layerByStage,
  };
}

interface StageMetrics {
  process: ProcessStep;
  accentColor: string;
  stepCount: number;
  stepShapes: GranularStepShape[];
  stepHeights: number[];
  headerWidth: number;
  headerHeight: number;
  laneWidth: number;
  laneHeight: number;
}

export function buildGranularFlowchart(
  system: ProcessSystem,
  orientation: FlowchartOrientation,
  selectedStepKey: string | null,
  selectedProcessId: string | null,
  callbacks: GranularFlowchartCallbacks,
  hoveredEdgeId: string | null = null,
): GranularFlowchartResult {
  const visibleProcesses = system.processes.filter((p) => !p.hidden);
  if (visibleProcesses.length === 0) {
    return { nodes: [], edges: [], stageOrder: [] };
  }

  const visibleIdSet = new Set(visibleProcesses.map((p) => p.id));
  const { links } = analyzeSystem(system);
  const visibleLinks = links.filter(
    (link) =>
      link.sourceProcessId !== link.targetProcessId &&
      visibleIdSet.has(link.sourceProcessId) &&
      visibleIdSet.has(link.targetProcessId),
  );

  const {
    stageOrder,
    inEdgesByStage,
    outEdgesByStage,
    autoOutEdgesByStage,
    layerByStage,
  } = computeStageTopology(visibleProcesses, visibleLinks);

  const parsedSelectedStep = parseGranularStepKey(selectedStepKey);
  const effectiveSelectedProcessId = selectedProcessId ?? parsedSelectedStep?.processId ?? null;

  // Identify entry stages (no incoming links, or first stage if cyclic) and exit stages
  const entryStageIds = new Set<string>();
  const exitStageIds = new Set<string>();
  for (const proc of stageOrder) {
    if ((inEdgesByStage.get(proc.id)?.size ?? 0) === 0) {
      entryStageIds.add(proc.id);
    }
    const totalOut = outEdgesByStage.get(proc.id)?.size ?? 0;
    const autoOut = autoOutEdgesByStage.get(proc.id)?.size ?? 0;
    if (totalOut === 0 || (autoOut === 0 && (inEdgesByStage.get(proc.id)?.size ?? 0) > 0)) {
      exitStageIds.add(proc.id);
    }
  }
  if (entryStageIds.size === 0 && stageOrder.length > 0) {
    entryStageIds.add(stageOrder[0].id);
  }
  if (exitStageIds.size === 0 && stageOrder.length > 0) {
    exitStageIds.add(stageOrder[stageOrder.length - 1].id);
  }

  // 2D Swimlane metrics:
  // - LR: stages flow Left -> Right (columns); steps inside each stage flow Top -> Bottom
  // - TB: stages flow Top -> Bottom (rows); steps inside each stage flow Left -> Right
  const headerHeight =
    orientation === 'LR'
      ? GRANULAR_LAYOUT.stageHeaderHeightLR
      : GRANULAR_LAYOUT.stageHeaderHeightTB;

  const metricsById = new Map<string, StageMetrics>();
  for (const process of stageOrder) {
    const accentColor = getDomainAccentColor(process.systemType);
    const isEntryStage = entryStageIds.has(process.id);
    const isExitStage = exitStageIds.has(process.id);
    const activities = process.activities;
    const count = activities.length;

    const stepShapes: GranularStepShape[] = [];
    const stepHeights: number[] = [];

    if (count === 0) {
      stepShapes.push('process');
      stepHeights.push(GRANULAR_LAYOUT.stepMinHeight);
    } else {
      for (let i = 0; i < count; i += 1) {
        const isFirstInStage = i === 0;
        const isLastInStage = i === count - 1;
        const isFirstOverall = isEntryStage && isFirstInStage;
        const isLastOverall = isExitStage && isLastInStage;
        const shape = classifyStepShape(
          activities[i],
          isFirstOverall,
          isLastOverall,
          isFirstInStage,
          isLastInStage,
        );
        stepShapes.push(shape);
        stepHeights.push(estimateStepHeight(activities[i], shape));
      }
    }

    const slotCount = Math.max(1, count);
    if (orientation === 'LR') {
      // Vertical stage column: header at top, steps stacked vertically underneath
      const laneWidth = Math.max(GRANULAR_LAYOUT.minStageHeaderWidth, GRANULAR_LAYOUT.stepWidth);
      const stepsColHeight =
        stepHeights.reduce((sum, h) => sum + h, 0) +
        Math.max(0, stepHeights.length - 1) * GRANULAR_LAYOUT.stepGapY;
      const laneHeight = headerHeight + GRANULAR_LAYOUT.stageHeaderGap + stepsColHeight;

      metricsById.set(process.id, {
        process,
        accentColor,
        stepCount: count,
        stepShapes,
        stepHeights,
        headerWidth: laneWidth,
        headerHeight,
        laneWidth,
        laneHeight,
      });
    } else {
      // Horizontal stage row: header bar at top, steps laid out Left -> Right underneath
      const stepsRowWidth =
        slotCount * GRANULAR_LAYOUT.stepWidth + (slotCount - 1) * GRANULAR_LAYOUT.stepGapX;
      const laneWidth = Math.max(GRANULAR_LAYOUT.minStageHeaderWidth, stepsRowWidth);
      const maxStepHeight = Math.max(...stepHeights, GRANULAR_LAYOUT.stepMinHeight);
      const laneHeight = headerHeight + GRANULAR_LAYOUT.stageHeaderGap + maxStepHeight;

      metricsById.set(process.id, {
        process,
        accentColor,
        stepCount: count,
        stepShapes,
        stepHeights,
        headerWidth: laneWidth,
        headerHeight,
        laneWidth,
        laneHeight,
      });
    }
  }

  // Group stages into sorted topological layers
  const stagesByLayer = new Map<number, ProcessStep[]>();
  for (const proc of stageOrder) {
    const layer = layerByStage.get(proc.id) ?? 0;
    const bucket = stagesByLayer.get(layer) ?? [];
    bucket.push(proc);
    stagesByLayer.set(layer, bucket);
  }
  const sortedLayerIndices = Array.from(stagesByLayer.keys()).sort((a, b) => a - b);

  // Assign zero-overlap 2D swimlane origins for LR (columns L->R) or TB (rows T->B)
  const stageOriginById = new Map<string, { x: number; y: number }>();

  if (orientation === 'LR') {
    let cursorX = GRANULAR_LAYOUT.startX;
    for (const layerIdx of sortedLayerIndices) {
      const procs = stagesByLayer.get(layerIdx) ?? [];
      const layerWidth = Math.max(...procs.map((p) => metricsById.get(p.id)!.laneWidth));
      let cursorY = GRANULAR_LAYOUT.startY;
      for (const proc of procs) {
        const m = metricsById.get(proc.id)!;
        stageOriginById.set(proc.id, { x: cursorX, y: cursorY });
        cursorY += m.laneHeight + GRANULAR_LAYOUT.lrStageGapY;
      }
      cursorX += layerWidth + GRANULAR_LAYOUT.lrStageGapX;
    }
  } else {
    let cursorY = GRANULAR_LAYOUT.startY;
    for (const layerIdx of sortedLayerIndices) {
      const procs = stagesByLayer.get(layerIdx) ?? [];
      const layerHeight = Math.max(...procs.map((p) => metricsById.get(p.id)!.laneHeight));
      let cursorX = GRANULAR_LAYOUT.startX;
      for (const proc of procs) {
        const m = metricsById.get(proc.id)!;
        stageOriginById.set(proc.id, { x: cursorX, y: cursorY });
        cursorX += m.laneWidth + GRANULAR_LAYOUT.tbStageGapX;
      }
      cursorY += layerHeight + GRANULAR_LAYOUT.tbStageGapY;
    }
  }

  // Emit stage header nodes, step nodes, and intra-stage step edges
  const nodes: GranularFlowchartNode[] = [];
  const edges: GranularFlowchartEdge[] = [];
  const firstStepNodeIdByProcess = new Map<string, string>();
  const lastStepNodeIdByProcess = new Map<string, string>();

  for (const process of stageOrder) {
    const metrics = metricsById.get(process.id)!;
    const origin = stageOriginById.get(process.id)!;
    const isStageSelected = effectiveSelectedProcessId === process.id;

    // 1. Stage Header Node
    nodes.push({
      id: granularStageNodeId(process.id),
      type: GRANULAR_STAGE_NODE_TYPE,
      position: { x: origin.x, y: origin.y },
      measured: {
        width: metrics.headerWidth,
        height: metrics.headerHeight,
      },
      style: { width: metrics.headerWidth },
      selected: isStageSelected && !selectedStepKey,
      data: {
        processId: process.id,
        code: process.code,
        name: process.name,
        systemType: process.systemType,
        owner: process.owner,
        stepCount: process.activities.length,
        isSelected: isStageSelected,
        colorAccent: metrics.accentColor,
        orientation,
        laneWidth: metrics.laneWidth,
        laneHeight: metrics.laneHeight,
        onAddStep: callbacks.onAddStep,
        onOpenTurtle: callbacks.onOpenTurtle,
        onDeleteProcess: callbacks.onDeleteProcess,
        onSelectStage: callbacks.onSelectStage,
      },
    });

    // 2. Step Nodes (or empty-stage placeholder node)
    if (process.activities.length === 0) {
      const emptyId = granularEmptyStepNodeId(process.id);
      const stepOffsetX = Math.round((metrics.laneWidth - GRANULAR_LAYOUT.stepWidth) / 2);
      const stepY = origin.y + metrics.headerHeight + GRANULAR_LAYOUT.stageHeaderGap;
      firstStepNodeIdByProcess.set(process.id, emptyId);
      lastStepNodeIdByProcess.set(process.id, emptyId);

      nodes.push({
        id: emptyId,
        type: GRANULAR_STEP_NODE_TYPE,
        position: { x: origin.x + stepOffsetX, y: stepY },
        measured: {
          width: GRANULAR_LAYOUT.stepWidth,
          height: GRANULAR_LAYOUT.stepMinHeight,
        },
        style: { width: GRANULAR_LAYOUT.stepWidth },
        selected: false,
        data: {
          stepKey: granularStepKey(process.id, -1),
          processId: process.id,
          processCode: process.code,
          processName: process.name,
          processDomain: process.systemType,
          colorAccent: metrics.accentColor,
          orientation,
          stepIndex: -1,
          totalStepsInStage: 0,
          text: '+ Add first step',
          shape: 'process',
          isSelected: false,
          isStageSelected,
          isEmptyPlaceholder: true,
          onEditText: callbacks.onEditText,
          onInsertAfter: callbacks.onInsertAfter,
          onMoveStep: callbacks.onMoveStep,
          onDeleteStep: callbacks.onDeleteStep,
          onSelectStep: callbacks.onSelectStep,
          onOpenTurtle: callbacks.onOpenTurtle,
        },
      });
      continue;
    }

    const totalSteps = process.activities.length;
    firstStepNodeIdByProcess.set(process.id, granularStepNodeId(process.id, 0));
    lastStepNodeIdByProcess.set(process.id, granularStepNodeId(process.id, totalSteps - 1));

    const lrStepOffsetX = Math.round((metrics.laneWidth - GRANULAR_LAYOUT.stepWidth) / 2);
    const tbStepsTotalWidth =
      totalSteps * GRANULAR_LAYOUT.stepWidth + (totalSteps - 1) * GRANULAR_LAYOUT.stepGapX;
    const tbStartOffsetX = Math.max(0, Math.round((metrics.laneWidth - tbStepsTotalWidth) / 2));

    let lrCursorY = origin.y + metrics.headerHeight + GRANULAR_LAYOUT.stageHeaderGap;

    for (let i = 0; i < totalSteps; i += 1) {
      const stepId = granularStepNodeId(process.id, i);
      const stepKey = granularStepKey(process.id, i);
      const shape = metrics.stepShapes[i];
      const stepHeight = metrics.stepHeights[i];
      const isStepSelected = selectedStepKey === stepKey;

      const position =
        orientation === 'LR'
          ? {
              x: origin.x + lrStepOffsetX,
              y: lrCursorY,
            }
          : {
              x: origin.x + tbStartOffsetX + i * (GRANULAR_LAYOUT.stepWidth + GRANULAR_LAYOUT.stepGapX),
              y: origin.y + metrics.headerHeight + GRANULAR_LAYOUT.stageHeaderGap,
            };

      if (orientation === 'LR') {
        lrCursorY += stepHeight + GRANULAR_LAYOUT.stepGapY;
      }

      nodes.push({
        id: stepId,
        type: GRANULAR_STEP_NODE_TYPE,
        position,
        measured: {
          width: GRANULAR_LAYOUT.stepWidth,
          height: stepHeight,
        },
        style: { width: GRANULAR_LAYOUT.stepWidth },
        selected: isStepSelected,
        data: {
          stepKey,
          processId: process.id,
          processCode: process.code,
          processName: process.name,
          processDomain: process.systemType,
          colorAccent: metrics.accentColor,
          orientation,
          stepIndex: i,
          totalStepsInStage: totalSteps,
          text: process.activities[i],
          shape,
          isSelected: isStepSelected,
          isStageSelected,
          onEditText: callbacks.onEditText,
          onInsertAfter: callbacks.onInsertAfter,
          onMoveStep: callbacks.onMoveStep,
          onDeleteStep: callbacks.onDeleteStep,
          onSelectStep: callbacks.onSelectStep,
          onOpenTurtle: callbacks.onOpenTurtle,
        },
      });

      // 3. Intra-stage sequential edge:
      //    LR -> Bottom ('step-out') to Top ('step-in')
      //    TB -> Right ('step-out') to Left ('step-in')
      if (i < totalSteps - 1) {
        const edgeId = `gf-step-edge::${process.id}::${i}->${i + 1}`;
        const nextStepKey = granularStepKey(process.id, i + 1);
        const isEdgeHighlighted = hoveredEdgeId
          ? hoveredEdgeId === edgeId
          : isStageSelected || selectedStepKey === stepKey || selectedStepKey === nextStepKey;

        edges.push({
          id: edgeId,
          type: 'animatedFlow',
          source: stepId,
          target: granularStepNodeId(process.id, i + 1),
          sourceHandle: GRANULAR_STEP_OUT_HANDLE,
          targetHandle: GRANULAR_STEP_IN_HANDLE,
          zIndex: 0,
          data: {
            label: '',
            items: [],
            categoryColor: metrics.accentColor,
            isHighlighted: isEdgeHighlighted,
            isDimmed: false,
            edgeKind: 'io_flow',
            isFlowchartEdge: true,
            flowchartTooltip: `${process.code}.${i + 1} → ${process.code}.${i + 2}`,
            onHoverEdge: callbacks.onHoverEdge,
          },
        });
      }
    }
  }

  // 4. Cross-stage handoff edges:
  //    LR -> Right ('handoff-out') of source last step to Left ('handoff-in') of target first step
  //    TB -> Bottom ('handoff-out') of source last step to Top ('handoff-in') of target first step
  const autoGroups = new Map<
    string,
    {
      sourceProcessId: string;
      targetProcessId: string;
      items: CatalogItem[];
    }
  >();
  const manualLinks: ProcessLink[] = [];

  for (const link of visibleLinks) {
    if (link.manual && link.manualLinkId) {
      manualLinks.push(link);
    } else {
      const pairKey = `${link.sourceProcessId}__${link.targetProcessId}`;
      const existing = autoGroups.get(pairKey) ?? {
        sourceProcessId: link.sourceProcessId,
        targetProcessId: link.targetProcessId,
        items: [],
      };
      if (!existing.items.some((item) => item.id === link.item.id)) {
        existing.items.push(link.item);
      }
      autoGroups.set(pairKey, existing);
    }
  }

  for (const [pairKey, group] of autoGroups.entries()) {
    const sourceNodeId = lastStepNodeIdByProcess.get(group.sourceProcessId);
    const targetNodeId = firstStepNodeIdByProcess.get(group.targetProcessId);
    if (!sourceNodeId || !targetNodeId || group.items.length === 0) continue;

    const primaryItem = group.items[0];
    const label =
      group.items.length === 1
        ? primaryItem.name
        : `${primaryItem.name} (+${group.items.length - 1})`;
    const edgeId = `gf-handoff-auto::${pairKey}`;
    const isHighlighted = hoveredEdgeId
      ? hoveredEdgeId === edgeId
      : effectiveSelectedProcessId === group.sourceProcessId ||
        effectiveSelectedProcessId === group.targetProcessId;

    edges.push({
      id: edgeId,
      type: 'animatedFlow',
      source: sourceNodeId,
      target: targetNodeId,
      sourceHandle: GRANULAR_HANDOFF_OUT_HANDLE,
      targetHandle: GRANULAR_HANDOFF_IN_HANDLE,
      zIndex: 0,
      data: {
        label,
        items: group.items,
        categoryColor: CATEGORY_META.io.colorExpr,
        isHighlighted,
        isDimmed: false,
        edgeKind: 'io_flow',
        isFlowchartEdge: false,
        sourceProcessId: group.sourceProcessId,
        targetProcessId: group.targetProcessId,
        autoLinkItemId: primaryItem.id,
        flowchartTooltip: `Auto-link (${group.items.length}): ${group.items.map((i) => i.name).join(', ')}`,
        onRequestDeleteAutoLink: callbacks.onRequestDeleteAutoLink,
        onHoverEdge: callbacks.onHoverEdge,
      },
    });
  }

  for (const link of manualLinks) {
    const sourceNodeId = lastStepNodeIdByProcess.get(link.sourceProcessId);
    const targetNodeId = firstStepNodeIdByProcess.get(link.targetProcessId);
    if (!sourceNodeId || !targetNodeId || !link.manualLinkId) continue;

    const defaultLabel =
      link.targetItem && link.item.name !== link.targetItem.name
        ? `${link.item.name} → ${link.targetItem.name}`
        : link.item.name;
    const label = link.customLabel?.trim() || defaultLabel;
    const edgeId = `gf-handoff-manual::${link.manualLinkId}`;
    const isHighlighted = hoveredEdgeId
      ? hoveredEdgeId === edgeId
      : effectiveSelectedProcessId === link.sourceProcessId ||
        effectiveSelectedProcessId === link.targetProcessId;

    edges.push({
      id: edgeId,
      type: 'animatedFlow',
      source: sourceNodeId,
      target: targetNodeId,
      sourceHandle: GRANULAR_HANDOFF_OUT_HANDLE,
      targetHandle: GRANULAR_HANDOFF_IN_HANDLE,
      zIndex: 0,
      data: {
        label,
        items: link.targetItem ? [link.item, link.targetItem] : [link.item],
        categoryColor: MANUAL_LINK_COLOR,
        isHighlighted,
        isDimmed: false,
        edgeKind: 'manual_io_flow',
        isFlowchartEdge: false,
        manualLinkId: link.manualLinkId,
        sourceProcessId: link.sourceProcessId,
        targetProcessId: link.targetProcessId,
        flowchartTooltip: `Manual link: ${label}`,
        onDeleteManualLink: callbacks.onDeleteManualLink,
        onHoverEdge: callbacks.onHoverEdge,
      },
    });
  }

  return { nodes, edges, stageOrder };
}
