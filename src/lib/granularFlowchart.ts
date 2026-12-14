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
  type GranularBranchType,
  type GranularLayoutState,
  type GranularStageBoxLayout,
  type GranularStageNodeData,
  type GranularStepFlowLink,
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
  onResizeStage?: (processId: string, box: GranularStageBoxLayout) => void;
  onTidyStage?: (processId: string) => void;
  onChangeShape?: (processId: string, stepIndex: number, shape?: GranularStepShape) => void;
  onDeleteManualLink?: (manualLinkId: string) => void;
  onRequestDeleteAutoLink?: (draft: AutoLinkDeleteDraft) => void;
  onDeleteStepFlowLink?: (linkId: string) => void;
  onCycleStepFlowBranch?: (linkId: string) => void;
  onSuppressAutoStepEdge?: (edgeKey: string) => void;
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
  stepWidth: 268,
  stepMinHeight: 108,
  stageHeaderHeightLR: 74,
  stageHeaderHeightTB: 54,
  stagePadX: 26,
  stagePadTop: 22,
  stagePadBottom: 28,
  minStageWidth: 320,
  minStageHeight: 212,
  stepGapX: 52,
  stepGapY: 44,
  lrStageGapX: 112,
  lrStageGapY: 72,
  tbStageGapX: 96,
  tbStageGapY: 96,
} as const;

export const GRANULAR_BRANCH_META: Record<
  GranularBranchType,
  { label: string; color: string; next: GranularBranchType }
> = {
  yes: { label: 'Yes', color: '#22c55e', next: 'no' },
  no: { label: 'No', color: '#f87171', next: 'rework' },
  rework: { label: 'Rework', color: '#f59e0b', next: 'default' },
  default: { label: 'Next', color: '#38bdf8', next: 'yes' },
};

const DECISION_KEYWORD_REGEX =
  /\b(gate|check|checks|checking|verify|verifying|verification|re-verification|inspect|inspecting|inspection|validate|validating|validation|sampling|audit|auditing|pass|hold|qc|iqc|test|testing|rose|fai|mrb|flag|flagging|quarantine|ncr|decision|approve|approval)\b|\?/i;

export function granularStepKey(processId: string, stepIndex: number): string {
  return `${processId}::${stepIndex}`;
}

export function autoStepEdgeKey(processId: string, fromIndex: number, toIndex: number): string {
  return `${processId}::${fromIndex}->${toIndex}`;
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

export function extractStepTargetFromGranularNodeId(
  nodeId: string,
): { processId: string; stepIndex: number } | null {
  if (!nodeId.startsWith('gf-step::')) return null;
  const rest = nodeId.slice('gf-step::'.length);
  const sep = rest.lastIndexOf('::');
  if (sep <= 0) return null;
  const processId = rest.slice(0, sep);
  const stepIndex = Number.parseInt(rest.slice(sep + 2), 10);
  if (Number.isNaN(stepIndex)) return null;
  return { processId, stepIndex };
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

export function estimateStepHeight(text: string, shape: GranularStepShape): number {
  const charCount = Math.max(1, text.trim().length);
  const charsPerLine = shape === 'decision' ? 27 : 31;
  const lines = Math.max(2, Math.ceil(charCount / charsPerLine));
  const chromeHeight = shape === 'decision' ? 66 : 58;
  return Math.max(GRANULAR_LAYOUT.stepMinHeight, chromeHeight + lines * 18);
}

export function getStageHeaderHeight(orientation: FlowchartOrientation): number {
  return orientation === 'LR'
    ? GRANULAR_LAYOUT.stageHeaderHeightLR
    : GRANULAR_LAYOUT.stageHeaderHeightTB;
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
  stepShapeOverrides: (GranularStepShape | undefined)[];
  stepHeights: number[];
  stepRelPositions: { x: number; y: number }[];
  hasCustomStepPositions: boolean;
  headerHeight: number;
  minBoxWidth: number;
  minBoxHeight: number;
  boxWidth: number;
  boxHeight: number;
}

/** Pick smart source/target handles when a custom step link didn't explicitly specify handles */
function inferHandlesForStepLink(
  sourceAbs: { x: number; y: number; h: number },
  targetAbs: { x: number; y: number; h: number },
  orientation: FlowchartOrientation,
): { sourceHandle: string; targetHandle: string } {
  const dx = targetAbs.x - sourceAbs.x;
  const dy = targetAbs.y - sourceAbs.y;

  // Map geometric direction onto the orientation-dependent handle IDs:
  // LR: Top=step-in, Bottom=step-out, Left=handoff-in, Right=handoff-out
  // TB: Left=step-in, Right=step-out, Top=handoff-in, Bottom=handoff-out
  const handleAt = (side: 'top' | 'bottom' | 'left' | 'right'): string => {
    if (orientation === 'LR') {
      if (side === 'top') return GRANULAR_STEP_IN_HANDLE;
      if (side === 'bottom') return GRANULAR_STEP_OUT_HANDLE;
      if (side === 'left') return GRANULAR_HANDOFF_IN_HANDLE;
      return GRANULAR_HANDOFF_OUT_HANDLE;
    }
    if (side === 'left') return GRANULAR_STEP_IN_HANDLE;
    if (side === 'right') return GRANULAR_STEP_OUT_HANDLE;
    if (side === 'top') return GRANULAR_HANDOFF_IN_HANDLE;
    return GRANULAR_HANDOFF_OUT_HANDLE;
  };

  if (Math.abs(dx) > Math.abs(dy) * 1.15) {
    return dx >= 0
      ? { sourceHandle: handleAt('right'), targetHandle: handleAt('left') }
      : { sourceHandle: handleAt('left'), targetHandle: handleAt('right') };
  }

  return dy >= 0
    ? { sourceHandle: handleAt('bottom'), targetHandle: handleAt('top') }
    : { sourceHandle: handleAt('right'), targetHandle: handleAt('right') };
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

  const savedLayout = system.granularLayout;
  const savedStagePositions = savedLayout?.stagePositions ?? {};
  const savedStepPositions = savedLayout?.stepPositions ?? {};
  const savedStepShapes = savedLayout?.stepShapes ?? {};
  const customStepLinks = savedLayout?.customStepLinks ?? [];
  const suppressedSet = new Set(savedLayout?.suppressedStepEdges ?? []);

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

  const headerHeight = getStageHeaderHeight(orientation);
  const minStepY = headerHeight + 16;
  const minStepX = 16;

  // Compute each stage's step shapes, relative step positions, and encompassing container dimensions
  const metricsById = new Map<string, StageMetrics>();

  for (const process of stageOrder) {
    const accentColor = getDomainAccentColor(process.systemType);
    const isEntryStage = entryStageIds.has(process.id);
    const isExitStage = exitStageIds.has(process.id);
    const activities = process.activities;
    const count = activities.length;

    const stepShapes: GranularStepShape[] = [];
    const stepShapeOverrides: (GranularStepShape | undefined)[] = [];
    const stepHeights: number[] = [];
    const stepRelPositions: { x: number; y: number }[] = [];
    let hasCustomStepPositions = false;

    if (count === 0) {
      stepShapes.push('process');
      stepShapeOverrides.push(undefined);
      stepHeights.push(GRANULAR_LAYOUT.stepMinHeight);
      stepRelPositions.push({
        x: GRANULAR_LAYOUT.stagePadX,
        y: headerHeight + GRANULAR_LAYOUT.stagePadTop,
      });
    } else {
      let defaultCursorY = headerHeight + GRANULAR_LAYOUT.stagePadTop;

      for (let i = 0; i < count; i += 1) {
        const key = granularStepKey(process.id, i);
        const override = savedStepShapes[key];
        const isFirstInStage = i === 0;
        const isLastInStage = i === count - 1;
        const isFirstOverall = isEntryStage && isFirstInStage;
        const isLastOverall = isExitStage && isLastInStage;
        const autoShape = classifyStepShape(
          activities[i],
          isFirstOverall,
          isLastOverall,
          isFirstInStage,
          isLastInStage,
        );
        const shape = override ?? autoShape;
        const stepHeight = estimateStepHeight(activities[i], shape);

        stepShapes.push(shape);
        stepShapeOverrides.push(override);
        stepHeights.push(stepHeight);

        const defaultPos =
          orientation === 'LR'
            ? {
                x: GRANULAR_LAYOUT.stagePadX,
                y: defaultCursorY,
              }
            : {
                x:
                  GRANULAR_LAYOUT.stagePadX +
                  i * (GRANULAR_LAYOUT.stepWidth + GRANULAR_LAYOUT.stepGapX),
                y: headerHeight + GRANULAR_LAYOUT.stagePadTop,
              };

        if (orientation === 'LR') {
          defaultCursorY += stepHeight + GRANULAR_LAYOUT.stepGapY;
        }

        const savedPos = savedStepPositions[key];
        if (savedPos && Number.isFinite(savedPos.x) && Number.isFinite(savedPos.y)) {
          hasCustomStepPositions = true;
          stepRelPositions.push({
            x: Math.max(minStepX, Math.round(savedPos.x)),
            y: Math.max(minStepY, Math.round(savedPos.y)),
          });
        } else {
          stepRelPositions.push(defaultPos);
        }
      }
    }

    let maxStepRight = GRANULAR_LAYOUT.stagePadX + GRANULAR_LAYOUT.stepWidth;
    let maxStepBottom = headerHeight + GRANULAR_LAYOUT.stagePadTop + GRANULAR_LAYOUT.stepMinHeight;

    for (let i = 0; i < stepRelPositions.length; i += 1) {
      const pos = stepRelPositions[i];
      const h = stepHeights[i] ?? GRANULAR_LAYOUT.stepMinHeight;
      maxStepRight = Math.max(maxStepRight, pos.x + GRANULAR_LAYOUT.stepWidth);
      maxStepBottom = Math.max(maxStepBottom, pos.y + h);
    }

    const minBoxWidth = Math.max(
      GRANULAR_LAYOUT.minStageWidth,
      maxStepRight + GRANULAR_LAYOUT.stagePadX,
    );
    const minBoxHeight = Math.max(
      GRANULAR_LAYOUT.minStageHeight,
      maxStepBottom + GRANULAR_LAYOUT.stagePadBottom,
    );

    const savedStageBox = savedStagePositions[process.id];
    const boxWidth = Math.max(
      minBoxWidth,
      savedStageBox?.width && Number.isFinite(savedStageBox.width)
        ? Math.round(savedStageBox.width)
        : 0,
    );
    const boxHeight = Math.max(
      minBoxHeight,
      savedStageBox?.height && Number.isFinite(savedStageBox.height)
        ? Math.round(savedStageBox.height)
        : 0,
    );

    metricsById.set(process.id, {
      process,
      accentColor,
      stepCount: count,
      stepShapes,
      stepShapeOverrides,
      stepHeights,
      stepRelPositions,
      hasCustomStepPositions,
      headerHeight,
      minBoxWidth,
      minBoxHeight,
      boxWidth,
      boxHeight,
    });
  }

  // Group stages into sorted topological layers for default zero-overlap container placement
  const stagesByLayer = new Map<number, ProcessStep[]>();
  for (const proc of stageOrder) {
    const layer = layerByStage.get(proc.id) ?? 0;
    const bucket = stagesByLayer.get(layer) ?? [];
    bucket.push(proc);
    stagesByLayer.set(layer, bucket);
  }
  const sortedLayerIndices = Array.from(stagesByLayer.keys()).sort((a, b) => a - b);

  const stageOriginById = new Map<string, { x: number; y: number }>();

  if (orientation === 'LR') {
    let cursorX = GRANULAR_LAYOUT.startX;
    for (const layerIdx of sortedLayerIndices) {
      const procs = stagesByLayer.get(layerIdx) ?? [];
      const layerWidth = Math.max(...procs.map((p) => metricsById.get(p.id)!.boxWidth));
      let cursorY = GRANULAR_LAYOUT.startY;
      for (const proc of procs) {
        const m = metricsById.get(proc.id)!;
        const saved = savedStagePositions[proc.id];
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
          stageOriginById.set(proc.id, { x: Math.round(saved.x), y: Math.round(saved.y) });
        } else {
          stageOriginById.set(proc.id, { x: cursorX, y: cursorY });
        }
        cursorY += m.boxHeight + GRANULAR_LAYOUT.lrStageGapY;
      }
      cursorX += layerWidth + GRANULAR_LAYOUT.lrStageGapX;
    }
  } else {
    let cursorY = GRANULAR_LAYOUT.startY;
    for (const layerIdx of sortedLayerIndices) {
      const procs = stagesByLayer.get(layerIdx) ?? [];
      const layerHeight = Math.max(...procs.map((p) => metricsById.get(p.id)!.boxHeight));
      let cursorX = GRANULAR_LAYOUT.startX;
      for (const proc of procs) {
        const m = metricsById.get(proc.id)!;
        const saved = savedStagePositions[proc.id];
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
          stageOriginById.set(proc.id, { x: Math.round(saved.x), y: Math.round(saved.y) });
        } else {
          stageOriginById.set(proc.id, { x: cursorX, y: cursorY });
        }
        cursorX += m.boxWidth + GRANULAR_LAYOUT.tbStageGapX;
      }
      cursorY += layerHeight + GRANULAR_LAYOUT.tbStageGapY;
    }
  }

  // Index custom step links so we don't duplicate an auto-edge when a custom link covers the exact same pair
  const customPairSet = new Set(
    customStepLinks.map(
      (link) =>
        `${link.sourceProcessId}::${link.sourceStepIndex}->${link.targetProcessId}::${link.targetStepIndex}`,
    ),
  );

  // Emit parent Stage Container nodes BEFORE their child Step nodes (React Flow requirement)
  const nodes: GranularFlowchartNode[] = [];
  const edges: GranularFlowchartEdge[] = [];
  const firstStepNodeIdByProcess = new Map<string, string>();
  const lastStepNodeIdByProcess = new Map<string, string>();
  const stepAbsBoundsByKey = new Map<string, { x: number; y: number; h: number }>();

  for (const process of stageOrder) {
    const metrics = metricsById.get(process.id)!;
    const origin = stageOriginById.get(process.id)!;
    const isStageSelected = effectiveSelectedProcessId === process.id;
    const stageNodeId = granularStageNodeId(process.id);

    // 1. Parent Encompassing Process Container Block
    nodes.push({
      id: stageNodeId,
      type: GRANULAR_STAGE_NODE_TYPE,
      position: { x: origin.x, y: origin.y },
      zIndex: 1,
      style: {
        width: metrics.boxWidth,
        height: metrics.boxHeight,
      },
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
        laneWidth: metrics.boxWidth,
        laneHeight: metrics.boxHeight,
        headerHeight: metrics.headerHeight,
        minBoxWidth: metrics.minBoxWidth,
        minBoxHeight: metrics.minBoxHeight,
        hasCustomStepPositions: metrics.hasCustomStepPositions,
        onAddStep: callbacks.onAddStep,
        onOpenTurtle: callbacks.onOpenTurtle,
        onDeleteProcess: callbacks.onDeleteProcess,
        onSelectStage: callbacks.onSelectStage,
        onResizeStage: callbacks.onResizeStage,
        onTidyStage: callbacks.onTidyStage,
      },
    });

    // 2. Child Step Nodes (or empty-stage placeholder node) inside the Process Container Block
    if (process.activities.length === 0) {
      const emptyId = granularEmptyStepNodeId(process.id);
      const relPos = metrics.stepRelPositions[0];
      firstStepNodeIdByProcess.set(process.id, emptyId);
      lastStepNodeIdByProcess.set(process.id, emptyId);

      nodes.push({
        id: emptyId,
        type: GRANULAR_STEP_NODE_TYPE,
        parentId: stageNodeId,
        draggable: false,
        zIndex: 5,
        position: { x: relPos.x, y: relPos.y },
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

    for (let i = 0; i < totalSteps; i += 1) {
      const stepId = granularStepNodeId(process.id, i);
      const stepKey = granularStepKey(process.id, i);
      const shape = metrics.stepShapes[i];
      const shapeOverride = metrics.stepShapeOverrides[i];
      const stepHeight = metrics.stepHeights[i];
      const relPos = metrics.stepRelPositions[i];
      const isStepSelected = selectedStepKey === stepKey;

      stepAbsBoundsByKey.set(stepKey, {
        x: origin.x + relPos.x,
        y: origin.y + relPos.y,
        h: stepHeight,
      });

      nodes.push({
        id: stepId,
        type: GRANULAR_STEP_NODE_TYPE,
        parentId: stageNodeId,
        zIndex: 5,
        position: relPos,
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
          shapeOverride,
          isSelected: isStepSelected,
          isStageSelected,
          onEditText: callbacks.onEditText,
          onInsertAfter: callbacks.onInsertAfter,
          onMoveStep: callbacks.onMoveStep,
          onDeleteStep: callbacks.onDeleteStep,
          onSelectStep: callbacks.onSelectStep,
          onOpenTurtle: callbacks.onOpenTurtle,
          onChangeShape: callbacks.onChangeShape,
        },
      });

      // 3. Auto intra-stage sequential edge (unless suppressed or replaced by a custom flow link)
      if (i < totalSteps - 1) {
        const pairKey = `${process.id}::${i}->${process.id}::${i + 1}`;
        const autoKey = autoStepEdgeKey(process.id, i, i + 1);
        if (!suppressedSet.has(autoKey) && !customPairSet.has(pairKey)) {
          const edgeId = `gf-step-edge::${process.id}::${i}->${i + 1}`;
          const nextStepKey = granularStepKey(process.id, i + 1);
          const isEdgeHighlighted = hoveredEdgeId
            ? hoveredEdgeId === edgeId
            : isStageSelected || selectedStepKey === stepKey || selectedStepKey === nextStepKey;

          const nextRelPos = metrics.stepRelPositions[i + 1];
          const smartHandles =
            metrics.hasCustomStepPositions && nextRelPos
              ? inferHandlesForStepLink(
                  { x: origin.x + relPos.x, y: origin.y + relPos.y, h: stepHeight },
                  {
                    x: origin.x + nextRelPos.x,
                    y: origin.y + nextRelPos.y,
                    h: metrics.stepHeights[i + 1] ?? GRANULAR_LAYOUT.stepMinHeight,
                  },
                  orientation,
                )
              : {
                  sourceHandle: GRANULAR_STEP_OUT_HANDLE,
                  targetHandle: GRANULAR_STEP_IN_HANDLE,
                };

          edges.push({
            id: edgeId,
            type: 'animatedFlow',
            source: stepId,
            target: granularStepNodeId(process.id, i + 1),
            sourceHandle: smartHandles.sourceHandle,
            targetHandle: smartHandles.targetHandle,
            zIndex: 3,
            data: {
              label: '',
              items: [],
              categoryColor: metrics.accentColor,
              isHighlighted: isEdgeHighlighted,
              isDimmed: false,
              edgeKind: 'io_flow',
              isFlowchartEdge: true,
              autoStepEdgeKey: autoKey,
              flowchartTooltip: `${process.code}.${i + 1} → ${process.code}.${i + 2}`,
              onSuppressAutoStepEdge: callbacks.onSuppressAutoStepEdge,
              onHoverEdge: callbacks.onHoverEdge,
            },
          });
        }
      }
    }
  }

  // 4. Custom step-to-step flow & decision branch edges (intra-stage or cross-stage)
  const processMap = new Map(stageOrder.map((p) => [p.id, p]));
  for (const link of customStepLinks) {
    const srcProc = processMap.get(link.sourceProcessId);
    const dstProc = processMap.get(link.targetProcessId);
    if (!srcProc || !dstProc) continue;
    if (
      link.sourceStepIndex < 0 ||
      link.sourceStepIndex >= srcProc.activities.length ||
      link.targetStepIndex < 0 ||
      link.targetStepIndex >= dstProc.activities.length
    ) {
      continue;
    }

    const srcKey = granularStepKey(link.sourceProcessId, link.sourceStepIndex);
    const dstKey = granularStepKey(link.targetProcessId, link.targetStepIndex);
    const srcBounds = stepAbsBoundsByKey.get(srcKey);
    const dstBounds = stepAbsBoundsByKey.get(dstKey);
    const inferred =
      srcBounds && dstBounds
        ? inferHandlesForStepLink(srcBounds, dstBounds, orientation)
        : { sourceHandle: GRANULAR_STEP_OUT_HANDLE, targetHandle: GRANULAR_STEP_IN_HANDLE };

    const branchType: GranularBranchType = link.branchType ?? 'default';
    const branchMeta = GRANULAR_BRANCH_META[branchType];
    const edgeId = `gf-custom-step-edge::${link.id}`;
    const isHighlighted = hoveredEdgeId
      ? hoveredEdgeId === edgeId
      : selectedStepKey === srcKey || selectedStepKey === dstKey;

    const displayLabel =
      link.label !== undefined
        ? link.label.trim()
        : branchType === 'default'
          ? ''
          : branchMeta.label;

    edges.push({
      id: edgeId,
      type: 'animatedFlow',
      source: granularStepNodeId(link.sourceProcessId, link.sourceStepIndex),
      target: granularStepNodeId(link.targetProcessId, link.targetStepIndex),
      sourceHandle: link.sourceHandle || inferred.sourceHandle,
      targetHandle: link.targetHandle || inferred.targetHandle,
      zIndex: 3,
      data: {
        label: displayLabel,
        items: [],
        categoryColor: branchMeta.color,
        isHighlighted,
        isDimmed: false,
        edgeKind: 'io_flow',
        isFlowchartEdge: true,
        stepFlowLinkId: link.id,
        branchType,
        flowchartTooltip: `${srcProc.code}.${link.sourceStepIndex + 1} → ${dstProc.code}.${link.targetStepIndex + 1}${displayLabel ? ` (${displayLabel})` : ''}`,
        onDeleteStepFlowLink: callbacks.onDeleteStepFlowLink,
        onCycleStepFlowBranch: callbacks.onCycleStepFlowBranch,
        onHoverEdge: callbacks.onHoverEdge,
      },
    });
  }

  // 5. Cross-stage handoff edges (synced with Turtle Diagram I/O items & Manual Links)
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
      zIndex: 3,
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
      zIndex: 3,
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

/* -------------------------------------------------------------------------- */
/* Pure GranularLayoutState remap helpers (keep Turtle & Flowchart in sync)   */
/* -------------------------------------------------------------------------- */

function remapRecordKeys<T>(
  record: Record<string, T> | undefined,
  processId: string,
  remapIndex: (idx: number) => number | null,
): Record<string, T> | undefined {
  if (!record) return undefined;
  const next: Record<string, T> = {};
  for (const [key, value] of Object.entries(record)) {
    const parsed = parseGranularStepKey(key);
    if (!parsed || parsed.processId !== processId) {
      next[key] = value;
      continue;
    }
    const mapped = remapIndex(parsed.stepIndex);
    if (mapped !== null && mapped >= 0) {
      next[granularStepKey(processId, mapped)] = value;
    }
  }
  return next;
}

function remapSuppressedEdges(
  suppressed: string[] | undefined,
  processId: string,
  remapIndex: (idx: number) => number | null,
): string[] | undefined {
  if (!suppressed) return undefined;
  const next: string[] = [];
  for (const key of suppressed) {
    const sep = key.indexOf('::');
    if (sep <= 0 || key.slice(0, sep) !== processId) {
      next.push(key);
      continue;
    }
    const pair = key.slice(sep + 2).split('->');
    if (pair.length !== 2) continue;
    const from = Number.parseInt(pair[0], 10);
    const to = Number.parseInt(pair[1], 10);
    const nextFrom = remapIndex(from);
    const nextTo = remapIndex(to);
    if (nextFrom !== null && nextTo !== null && nextTo === nextFrom + 1) {
      next.push(autoStepEdgeKey(processId, nextFrom, nextTo));
    }
  }
  return next;
}

export function remapGranularLayoutOnInsert(
  layout: GranularLayoutState | undefined,
  processId: string,
  insertIndex: number,
): GranularLayoutState | undefined {
  if (!layout) return undefined;
  const shift = (idx: number) => (idx >= insertIndex ? idx + 1 : idx);
  return {
    ...layout,
    stepPositions: remapRecordKeys(layout.stepPositions, processId, shift),
    stepShapes: remapRecordKeys(layout.stepShapes, processId, shift),
    suppressedStepEdges: remapSuppressedEdges(layout.suppressedStepEdges, processId, shift),
    customStepLinks: layout.customStepLinks?.map((link) => ({
      ...link,
      sourceStepIndex:
        link.sourceProcessId === processId ? shift(link.sourceStepIndex) : link.sourceStepIndex,
      targetStepIndex:
        link.targetProcessId === processId ? shift(link.targetStepIndex) : link.targetStepIndex,
    })),
  };
}

export function remapGranularLayoutOnDelete(
  layout: GranularLayoutState | undefined,
  processId: string,
  deleteIndex: number,
): GranularLayoutState | undefined {
  if (!layout) return undefined;
  const shift = (idx: number) => {
    if (idx === deleteIndex) return null;
    return idx > deleteIndex ? idx - 1 : idx;
  };
  return {
    ...layout,
    stepPositions: remapRecordKeys(layout.stepPositions, processId, shift),
    stepShapes: remapRecordKeys(layout.stepShapes, processId, shift),
    suppressedStepEdges: remapSuppressedEdges(layout.suppressedStepEdges, processId, shift),
    customStepLinks: layout.customStepLinks
      ?.map((link): GranularStepFlowLink | null => {
        const nextSrc =
          link.sourceProcessId === processId ? shift(link.sourceStepIndex) : link.sourceStepIndex;
        const nextDst =
          link.targetProcessId === processId ? shift(link.targetStepIndex) : link.targetStepIndex;
        if (nextSrc === null || nextDst === null) return null;
        return { ...link, sourceStepIndex: nextSrc, targetStepIndex: nextDst };
      })
      .filter((item): item is GranularStepFlowLink => item !== null),
  };
}

export function remapGranularLayoutOnMove(
  layout: GranularLayoutState | undefined,
  processId: string,
  fromIndex: number,
  toIndex: number,
): GranularLayoutState | undefined {
  if (!layout) return undefined;
  const swap = (idx: number) => {
    if (idx === fromIndex) return toIndex;
    if (idx === toIndex) return fromIndex;
    return idx;
  };
  return {
    ...layout,
    stepPositions: remapRecordKeys(layout.stepPositions, processId, swap),
    stepShapes: remapRecordKeys(layout.stepShapes, processId, swap),
    suppressedStepEdges: remapSuppressedEdges(layout.suppressedStepEdges, processId, swap),
    customStepLinks: layout.customStepLinks?.map((link) => ({
      ...link,
      sourceStepIndex:
        link.sourceProcessId === processId ? swap(link.sourceStepIndex) : link.sourceStepIndex,
      targetStepIndex:
        link.targetProcessId === processId ? swap(link.targetStepIndex) : link.targetStepIndex,
    })),
  };
}

export function remapGranularLayoutOnTransfer(
  layout: GranularLayoutState | undefined,
  fromProcessId: string,
  stepIndex: number,
  toProcessId: string,
  newTargetIndex: number,
): GranularLayoutState | undefined {
  if (!layout) return undefined;
  const oldKey = granularStepKey(fromProcessId, stepIndex);
  const transferredShape = layout.stepShapes?.[oldKey];
  const afterRemove = remapGranularLayoutOnDelete(layout, fromProcessId, stepIndex);
  if (!afterRemove) return undefined;

  const nextShapes = transferredShape
    ? {
        ...(afterRemove.stepShapes ?? {}),
        [granularStepKey(toProcessId, newTargetIndex)]: transferredShape,
      }
    : afterRemove.stepShapes;

  return {
    ...afterRemove,
    stepShapes: nextShapes,
  };
}

export function cleanupGranularLayoutOnDeleteProcess(
  layout: GranularLayoutState | undefined,
  processId: string,
): GranularLayoutState | undefined {
  if (!layout) return undefined;
  const nextStagePositions = layout.stagePositions ? { ...layout.stagePositions } : undefined;
  if (nextStagePositions) {
    delete nextStagePositions[processId];
  }
  const dropAll = () => null;
  return {
    ...layout,
    stagePositions: nextStagePositions,
    stepPositions: remapRecordKeys(layout.stepPositions, processId, dropAll),
    stepShapes: remapRecordKeys(layout.stepShapes, processId, dropAll),
    suppressedStepEdges: remapSuppressedEdges(layout.suppressedStepEdges, processId, dropAll),
    customStepLinks: layout.customStepLinks?.filter(
      (link) => link.sourceProcessId !== processId && link.targetProcessId !== processId,
    ),
  };
}
