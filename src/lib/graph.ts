import type { Edge, Node } from '@xyflow/react';
import { computeSystemHeatmap } from './heatmap';
import {
  CATEGORY_META,
  nonIoCategoryToField,
  type AnimatedEdgeData,
  type AutoLinkDeleteDraft,
  type CatalogItem,
  type CatalogUsage,
  type NodeShowMode,
  type ProcessLink,
  type ProcessNodeData,
  type ProcessStep,
  type ProcessSystem,
  type ResourceHubNodeData,
  type SystemAnalysis,
  type UtilCategoryFilter,
} from '../types/turtle';

export type TurtleNode = Node<ProcessNodeData, 'processTurtle'> | Node<ResourceHubNodeData, 'resourceHub'>;
export type TurtleEdge = Edge<AnimatedEdgeData, 'animatedFlow'>;

export function inputHandleId(itemId: string): string {
  return `in-${itemId}`;
}

export function outputHandleId(itemId: string): string {
  return `out-${itemId}`;
}

export function analyzeSystem(system: ProcessSystem): SystemAnalysis {
  const catalogMap: Record<string, CatalogItem> = {};
  for (const item of system.catalog) {
    catalogMap[item.id] = item;
  }

  const producersByItem = new Map<string, ProcessStep[]>();
  const consumersByItem = new Map<string, ProcessStep[]>();

  for (const process of system.processes) {
    for (const outId of process.outputs) {
      const list = producersByItem.get(outId) ?? [];
      list.push(process);
      producersByItem.set(outId, list);
    }
    for (const inId of process.inputs) {
      const list = consumersByItem.get(inId) ?? [];
      list.push(process);
      consumersByItem.set(inId, list);
    }
  }

  const links: ProcessLink[] = [];
  const autoKeySet = new Set<string>();
  for (const [itemId, producers] of producersByItem.entries()) {
    const consumers = consumersByItem.get(itemId) ?? [];
    const item = catalogMap[itemId];
    if (!item) continue;

    for (const producer of producers) {
      for (const consumer of consumers) {
        if (producer.id !== consumer.id) {
          autoKeySet.add(`${producer.id}::${itemId}::${consumer.id}::${itemId}`);
          links.push({
            id: `io::${producer.id}::${consumer.id}::${itemId}`,
            sourceProcessId: producer.id,
            targetProcessId: consumer.id,
            item,
          });
        }
      }
    }
  }

  const processMap = new Map(system.processes.map((p) => [p.id, p]));
  for (const manual of system.manualLinks ?? []) {
    if (manual.sourceProcessId === manual.targetProcessId) continue;
    const srcProc = processMap.get(manual.sourceProcessId);
    const dstProc = processMap.get(manual.targetProcessId);
    const srcItem = catalogMap[manual.sourceOutputId];
    const dstItem = catalogMap[manual.targetInputId];
    if (!srcProc || !dstProc || !srcItem || !dstItem) continue;
    if (!srcProc.outputs.includes(manual.sourceOutputId)) continue;
    if (!dstProc.inputs.includes(manual.targetInputId)) continue;

    const dupKey = `${manual.sourceProcessId}::${manual.sourceOutputId}::${manual.targetProcessId}::${manual.targetInputId}`;
    if (autoKeySet.has(dupKey)) continue;

    links.push({
      id: `manual::${manual.id}`,
      sourceProcessId: manual.sourceProcessId,
      targetProcessId: manual.targetProcessId,
      item: srcItem,
      targetItem: dstItem,
      manual: true,
      manualLinkId: manual.id,
      customLabel: manual.label,
    });
  }

  return { catalogMap, producersByItem, consumersByItem, links };
}

export function getCatalogUsage(system: ProcessSystem, itemId: string): CatalogUsage {
  const item = system.catalog.find((entry) => entry.id === itemId);
  if (!item) {
    return { processes: [], asInput: [], asOutput: [], total: 0 };
  }

  if (item.category === 'io') {
    const asOutput = system.processes.filter((p) => p.outputs.includes(itemId));
    const asInput = system.processes.filter((p) => p.inputs.includes(itemId));
    const combined = new Map<string, ProcessStep>();
    for (const proc of [...asOutput, ...asInput]) {
      combined.set(proc.id, proc);
    }
    return {
      processes: Array.from(combined.values()),
      asInput,
      asOutput,
      total: combined.size,
    };
  }

  const field = nonIoCategoryToField(item.category);
  const processes = system.processes.filter((p) => p[field].includes(itemId));
  return {
    processes,
    asInput: [],
    asOutput: [],
    total: processes.length,
  };
}

export function estimateProcessNodeSize(
  process: ProcessStep,
  showMode: NodeShowMode,
  shellFlowchartMode = true,
): { width: number; height: number } {
  if (showMode === 'SHELL_ONLY') {
    return shellFlowchartMode ? { width: 280, height: 112 } : { width: 300, height: 120 };
  }

  // +2 rows for the inline "+ Add / Connect" input & output handles
  const ioRows = Math.max(1, process.inputs.length) + Math.max(1, process.outputs.length) + 2;
  if (showMode === 'IO_HANDLES') {
    return { width: 342, height: 132 + ioRows * 34 };
  }

  const legItems =
    Math.min(4, process.resources.length) +
    Math.min(4, process.people.length) +
    Math.min(4, process.methods.length) +
    Math.min(4, process.criteria.length);

  return {
    width: 382,
    height: 210 + ioRows * 34 + Math.ceil(legItems / 2) * 30,
  };
}

export interface NodeCallbacks {
  onOpenTurtle: (processId: string) => void;
  onDeleteProcess?: (processId: string) => void;
  onJumpUtilization: (itemId: string) => void;
  onConnectorPickOutput?: (processId: string, outputId: string) => void;
  onConnectorPickInput?: (processId: string, inputId: string) => void;
  onConnectorPickNewOutput?: (processId: string) => void;
  onConnectorPickNewInput?: (processId: string) => void;
  onDeleteManualLink?: (manualLinkId: string) => void;
  onRequestDeleteAutoLink?: (draft: AutoLinkDeleteDraft) => void;
  onHoverEdge?: (edgeId: string | null) => void;
}

export const MANUAL_LINK_COLOR = '#3b82f6';

export function buildFlowGraph(
  system: ProcessSystem,
  showMode: NodeShowMode,
  callbacks: NodeCallbacks,
  heatmapEnabled = false,
  shellFlowchartMode = true,
): { nodes: TurtleNode[]; edges: TurtleEdge[] } {
  const { catalogMap, links } = analyzeSystem(system);
  const heatmap = computeSystemHeatmap(system);

  const nodes: TurtleNode[] = system.processes.map((process, index) => {
    const measured = estimateProcessNodeSize(process, showMode, shellFlowchartMode);
    return {
      id: process.id,
      type: 'processTurtle',
      hidden: Boolean(process.hidden),
      position: {
        x: 40 + (index % 3) * 420,
        y: 40 + Math.floor(index / 3) * 300,
      },
      measured,
      data: {
        process,
        catalogMap,
        showMode,
        shellFlowchartMode,
        isActiveHighlighted: false,
        isHighlighted: false,
        isDimmed: false,
        heatmapEnabled,
        heatMetrics: heatmap.byProcessId[process.id],
        connectorMode: false,
        connectorSource: null,
        onConnectorPickOutput: callbacks.onConnectorPickOutput,
        onConnectorPickInput: callbacks.onConnectorPickInput,
        onConnectorPickNewOutput: callbacks.onConnectorPickNewOutput,
        onConnectorPickNewInput: callbacks.onConnectorPickNewInput,
        onOpenTurtle: callbacks.onOpenTurtle,
        onDeleteProcess: callbacks.onDeleteProcess,
        onJumpUtilization: callbacks.onJumpUtilization,
      },
    };
  });

  const edges: TurtleEdge[] = [];
  if (showMode === 'SHELL_ONLY' && shellFlowchartMode) {
    // Traditional Flowchart Mode: aggregate all links between two stages into a single main flow arrow
    const grouped = new Map<
      string,
      {
        src: string;
        dst: string;
        items: CatalogItem[];
        flowLabels: string[];
        hasAuto: boolean;
        hasManual: boolean;
      }
    >();

    for (const link of links) {
      const key = `${link.sourceProcessId}__${link.targetProcessId}`;
      const existing = grouped.get(key) ?? {
        src: link.sourceProcessId,
        dst: link.targetProcessId,
        items: [],
        flowLabels: [],
        hasAuto: false,
        hasManual: false,
      };
      if (!existing.items.some((i) => i.id === link.item.id)) {
        existing.items.push(link.item);
      }
      const desc =
        link.manual && link.targetItem && link.item.name !== link.targetItem.name
          ? `${link.item.name} → ${link.targetItem.name}`
          : link.item.name;
      if (!existing.flowLabels.includes(desc)) {
        existing.flowLabels.push(desc);
      }
      if (link.manual) {
        existing.hasManual = true;
      } else {
        existing.hasAuto = true;
      }
      grouped.set(key, existing);
    }

    for (const [key, group] of grouped.entries()) {
      const onlyManual = group.hasManual && !group.hasAuto;
      edges.push({
        id: `flow-main::${key}`,
        type: 'animatedFlow',
        source: group.src,
        target: group.dst,
        sourceHandle: 'shell-out',
        targetHandle: 'shell-in',
        zIndex: 0,
        data: {
          label: '',
          flowchartTooltip: `${group.flowLabels.length} flow${group.flowLabels.length === 1 ? '' : 's'}: ${group.flowLabels.join(', ')}`,
          items: group.items,
          categoryColor: onlyManual ? MANUAL_LINK_COLOR : CATEGORY_META.io.colorExpr,
          isHighlighted: false,
          isDimmed: false,
          edgeKind: onlyManual ? 'manual_io_flow' : 'io_flow',
          isFlowchartEdge: true,
          onHoverEdge: callbacks.onHoverEdge,
        },
      });
    }
  } else {
    const useShellHandles = showMode === 'SHELL_ONLY';
    for (const link of links) {
      if (link.manual && link.targetItem) {
        const defaultLabel =
          link.item.name === link.targetItem.name
            ? link.item.name
            : `${link.item.name} → ${link.targetItem.name}`;
        edges.push({
          id: link.id,
          type: 'animatedFlow',
          source: link.sourceProcessId,
          target: link.targetProcessId,
          sourceHandle: useShellHandles ? 'shell-out' : outputHandleId(link.item.id),
          targetHandle: useShellHandles ? 'shell-in' : inputHandleId(link.targetItem.id),
          zIndex: 0,
          data: {
            label: link.customLabel?.trim() || defaultLabel,
            items: [link.item, link.targetItem],
            categoryColor: MANUAL_LINK_COLOR,
            isHighlighted: false,
            isDimmed: false,
            edgeKind: 'manual_io_flow',
            manualLinkId: link.manualLinkId,
            onDeleteManualLink: callbacks.onDeleteManualLink,
            onHoverEdge: callbacks.onHoverEdge,
          },
        });
      } else {
        edges.push({
          id: link.id,
          type: 'animatedFlow',
          source: link.sourceProcessId,
          target: link.targetProcessId,
          sourceHandle: useShellHandles ? 'shell-out' : outputHandleId(link.item.id),
          targetHandle: useShellHandles ? 'shell-in' : inputHandleId(link.item.id),
          zIndex: 0,
          data: {
            label: link.item.name,
            items: [link.item],
            categoryColor: CATEGORY_META.io.colorExpr,
            isHighlighted: false,
            isDimmed: false,
            edgeKind: 'io_flow',
            sourceProcessId: link.sourceProcessId,
            targetProcessId: link.targetProcessId,
            autoLinkItemId: link.item.id,
            onRequestDeleteAutoLink: callbacks.onRequestDeleteAutoLink,
            onHoverEdge: callbacks.onHoverEdge,
          },
        });
      }
    }
  }

  return { nodes, edges };
}

export function buildUtilizationGraph(
  system: ProcessSystem,
  selectedIds: string[],
  showAllCategory: boolean,
  categoryFilter: UtilCategoryFilter,
  callbacks: NodeCallbacks,
  heatmapEnabled = false,
): { nodes: TurtleNode[]; edges: TurtleEdge[] } {
  const { catalogMap } = analyzeSystem(system);
  const heatmap = computeSystemHeatmap(system);

  const hubItems: CatalogItem[] = showAllCategory
    ? system.catalog
        .filter((item) => (categoryFilter === 'all' ? item.category !== 'io' : item.category === categoryFilter))
        .sort((a, b) => getCatalogUsage(system, b.id).total - getCatalogUsage(system, a.id).total)
    : selectedIds.map((id) => catalogMap[id]).filter((item): item is CatalogItem => Boolean(item));

  const edges: TurtleEdge[] = [];
  const matchedByProcess = new Map<string, number>();

  for (const item of hubItems) {
    const usage = getCatalogUsage(system, item.id);
    for (const proc of usage.processes) {
      matchedByProcess.set(proc.id, (matchedByProcess.get(proc.id) ?? 0) + 1);
      let label = CATEGORY_META[item.category].shortLabel;
      if (item.category === 'io') {
        const isIn = proc.inputs.includes(item.id);
        const isOut = proc.outputs.includes(item.id);
        label = isIn && isOut ? 'In & Out' : isOut ? 'Output' : 'Input';
      }

      edges.push({
        id: `util::${item.id}::${proc.id}`,
        type: 'animatedFlow',
        source: `hub::${item.id}`,
        target: proc.id,
        sourceHandle: 'hub-out',
        targetHandle: 'shell-in',
        data: {
          label,
          items: [item],
          categoryColor: CATEGORY_META[item.category].colorExpr,
          isHighlighted: true,
          isDimmed: false,
          edgeKind: 'utilization',
        },
      });
    }
  }

  const hubSpacing = 104;
  const procSpacing = 122;
  const hubHeight = Math.max(0, (hubItems.length - 1) * hubSpacing);
  const procHeight = Math.max(0, (system.processes.length - 1) * procSpacing);
  const maxSpan = Math.max(hubHeight, procHeight);
  const hubOffsetY = 48 + (maxSpan - hubHeight) / 2;
  const procOffsetY = 48 + (maxSpan - procHeight) / 2;

  const hubNodes: TurtleNode[] = hubItems.map((item, idx) => ({
    id: `hub::${item.id}`,
    type: 'resourceHub',
    position: {
      x: 40,
      y: Math.round(hubOffsetY + idx * hubSpacing),
    },
    measured: { width: 274, height: 84 },
    data: {
      item,
      usedCount: getCatalogUsage(system, item.id).total,
      totalProcesses: system.processes.length,
      isActiveHighlighted: true,
      isHighlighted: true,
      isDimmed: false,
      heatmapEnabled,
      heatMetrics: heatmap.byCatalogItemId[item.id],
    },
  }));

  const processNodes: TurtleNode[] = system.processes.map((process, idx) => {
    const matchedCount = matchedByProcess.get(process.id) ?? 0;
    return {
      id: process.id,
      type: 'processTurtle',
      position: {
        x: 520,
        y: Math.round(procOffsetY + idx * procSpacing),
      },
      measured: { width: 280, height: 102 },
      data: {
        process,
        catalogMap,
        showMode: 'SHELL_ONLY',
        utilizationMode: true,
        matchedCount,
        isActiveHighlighted: matchedCount > 0,
        isHighlighted: matchedCount > 0,
        isDimmed: hubItems.length > 0 && matchedCount === 0,
        heatmapEnabled,
        heatMetrics: heatmap.byProcessId[process.id],
        onOpenTurtle: callbacks.onOpenTurtle,
        onJumpUtilization: callbacks.onJumpUtilization,
      },
    };
  });

  return {
    nodes: [...hubNodes, ...processNodes],
    edges,
  };
}

export function applyHighlightState(
  nodes: TurtleNode[],
  edges: TurtleEdge[],
  selectedNodeId: string | null,
  hoveredNodeId: string | null,
  isUtilizationMode: boolean,
  hoveredEdgeId: string | null = null,
): { nodes: TurtleNode[]; edges: TurtleEdge[] } {
  const focusId = hoveredNodeId ?? selectedNodeId;
  const hoveredEdge = hoveredEdgeId ? edges.find((e) => e.id === hoveredEdgeId) : undefined;

  if (!isUtilizationMode) {
    const nextNodes = nodes.map((node) => {
      const isSelected = node.id === selectedNodeId;
      const isHoveredEndpoint = Boolean(
        hoveredEdge && (node.id === hoveredEdge.source || node.id === hoveredEdge.target),
      );
      const isHovered = (node.id === hoveredNodeId || isHoveredEndpoint) && !isSelected;
      return {
        ...node,
        data: {
          ...node.data,
          isActiveHighlighted: isSelected,
          isHighlighted: isHovered,
          isDimmed: false,
        },
      } as TurtleNode;
    });

    const nextEdges = edges.map((edge) => {
      const isHighlighted = hoveredEdgeId
        ? edge.id === hoveredEdgeId
        : Boolean(focusId && (edge.source === focusId || edge.target === focusId));
      return {
        ...edge,
        zIndex: 0,
        data: edge.data
          ? {
              ...edge.data,
              isHighlighted,
              isDimmed: false,
            }
          : edge.data,
      };
    });

    return { nodes: nextNodes, edges: nextEdges };
  }

  if (!focusId) {
    const hasHubs = nodes.some((n) => n.id.startsWith('hub::'));
    return {
      nodes: nodes.map((node) => {
        if (node.id.startsWith('hub::')) {
          return {
            ...node,
            data: {
              ...node.data,
              isActiveHighlighted: true,
              isHighlighted: true,
              isDimmed: false,
            },
          } as TurtleNode;
        }

        const matched = Number((node.data as ProcessNodeData).matchedCount ?? 0) > 0;
        return {
          ...node,
          data: {
            ...node.data,
            isActiveHighlighted: matched,
            isHighlighted: matched,
            isDimmed: hasHubs && !matched,
          },
        } as TurtleNode;
      }),
      edges: edges.map((edge) => ({
        ...edge,
        zIndex: 0,
        data: edge.data
          ? {
              ...edge.data,
              isHighlighted: hoveredEdgeId ? edge.id === hoveredEdgeId : true,
              isDimmed: hoveredEdgeId ? edge.id !== hoveredEdgeId : false,
            }
          : edge.data,
      })),
    };
  }

  const connectedNodeIds = new Set<string>([focusId]);
  for (const edge of edges) {
    if (edge.source === focusId) connectedNodeIds.add(edge.target);
    if (edge.target === focusId) connectedNodeIds.add(edge.source);
  }

  const nextNodes = nodes.map((node) => {
    const isActive = node.id === selectedNodeId || node.id === hoveredNodeId;
    const isConnected = connectedNodeIds.has(node.id);
    return {
      ...node,
      data: {
        ...node.data,
        isActiveHighlighted: isActive,
        isHighlighted: isConnected,
        isDimmed: !isConnected,
      },
    } as TurtleNode;
  });

  const nextEdges = edges.map((edge) => {
    const isConnected = hoveredEdgeId
      ? edge.id === hoveredEdgeId
      : edge.source === focusId || edge.target === focusId;
    return {
      ...edge,
      zIndex: 0,
      data: edge.data
        ? {
            ...edge.data,
            isHighlighted: isConnected,
            isDimmed: !isConnected,
          }
        : edge.data,
    };
  });

  return { nodes: nextNodes, edges: nextEdges };
}
