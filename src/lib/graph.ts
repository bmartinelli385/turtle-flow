import type { Edge, Node } from '@xyflow/react';
import { computeSystemHeatmap } from './heatmap';
import {
  CATEGORY_META,
  nonIoCategoryToField,
  type AnimatedEdgeData,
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
  for (const [itemId, producers] of producersByItem.entries()) {
    const consumers = consumersByItem.get(itemId) ?? [];
    const item = catalogMap[itemId];
    if (!item) continue;

    for (const producer of producers) {
      for (const consumer of consumers) {
        if (producer.id !== consumer.id) {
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

export function estimateProcessNodeSize(process: ProcessStep, showMode: NodeShowMode): { width: number; height: number } {
  if (showMode === 'SHELL_ONLY') {
    return { width: 256, height: 102 };
  }

  const ioRows = Math.max(1, process.inputs.length) + Math.max(1, process.outputs.length);
  if (showMode === 'IO_HANDLES') {
    return { width: 288, height: 112 + ioRows * 28 };
  }

  const legItems =
    Math.min(4, process.resources.length) +
    Math.min(4, process.people.length) +
    Math.min(4, process.methods.length) +
    Math.min(4, process.criteria.length);

  return {
    width: 312,
    height: 184 + ioRows * 28 + Math.ceil(legItems / 2) * 26,
  };
}

export interface NodeCallbacks {
  onOpenTurtle: (processId: string) => void;
  onJumpUtilization: (itemId: string) => void;
}

export function buildFlowGraph(
  system: ProcessSystem,
  showMode: NodeShowMode,
  callbacks: NodeCallbacks,
  heatmapEnabled = false,
): { nodes: TurtleNode[]; edges: TurtleEdge[] } {
  const { catalogMap, links } = analyzeSystem(system);
  const heatmap = computeSystemHeatmap(system);

  const nodes: TurtleNode[] = system.processes.map((process, index) => {
    const measured = estimateProcessNodeSize(process, showMode);
    return {
      id: process.id,
      type: 'processTurtle',
      hidden: Boolean(process.hidden),
      position: {
        x: 40 + (index % 3) * 360,
        y: 40 + Math.floor(index / 3) * 260,
      },
      measured,
      data: {
        process,
        catalogMap,
        showMode,
        isActiveHighlighted: false,
        isHighlighted: false,
        isDimmed: false,
        heatmapEnabled,
        heatMetrics: heatmap.byProcessId[process.id],
        onOpenTurtle: callbacks.onOpenTurtle,
        onJumpUtilization: callbacks.onJumpUtilization,
      },
    };
  });

  const edges: TurtleEdge[] = [];
  if (showMode === 'SHELL_ONLY') {
    const grouped = new Map<string, { src: string; dst: string; items: CatalogItem[] }>();
    for (const link of links) {
      const key = `${link.sourceProcessId}__${link.targetProcessId}`;
      const existing = grouped.get(key) ?? {
        src: link.sourceProcessId,
        dst: link.targetProcessId,
        items: [],
      };
      if (!existing.items.some((i) => i.id === link.item.id)) {
        existing.items.push(link.item);
      }
      grouped.set(key, existing);
    }

    for (const [key, group] of grouped.entries()) {
      edges.push({
        id: `flow-grp::${key}`,
        type: 'animatedFlow',
        source: group.src,
        target: group.dst,
        sourceHandle: 'shell-out',
        targetHandle: 'shell-in',
        data: {
          label: group.items.length === 1 ? group.items[0].name : `${group.items.length} I/O links`,
          items: group.items,
          categoryColor: CATEGORY_META.io.colorExpr,
          isHighlighted: false,
          isDimmed: false,
          edgeKind: 'io_flow',
        },
      });
    }
  } else {
    for (const link of links) {
      edges.push({
        id: link.id,
        type: 'animatedFlow',
        source: link.sourceProcessId,
        target: link.targetProcessId,
        sourceHandle: outputHandleId(link.item.id),
        targetHandle: inputHandleId(link.item.id),
        data: {
          label: link.item.name,
          items: [link.item],
          categoryColor: CATEGORY_META.io.colorExpr,
          isHighlighted: false,
          isDimmed: false,
          edgeKind: 'io_flow',
        },
      });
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
): { nodes: TurtleNode[]; edges: TurtleEdge[] } {
  const focusId = hoveredNodeId ?? selectedNodeId;

  if (!focusId) {
    if (isUtilizationMode) {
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
          zIndex: 10,
          data: edge.data ? { ...edge.data, isHighlighted: true, isDimmed: false } : edge.data,
        })),
      };
    }

    return {
      nodes: nodes.map(
        (node) =>
          ({
            ...node,
            data: {
              ...node.data,
              isActiveHighlighted: false,
              isHighlighted: false,
              isDimmed: false,
            },
          }) as TurtleNode,
      ),
      edges: edges.map((edge) => ({
        ...edge,
        zIndex: 1,
        data: edge.data ? { ...edge.data, isHighlighted: false, isDimmed: false } : edge.data,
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
    const isConnected = edge.source === focusId || edge.target === focusId;
    return {
      ...edge,
      zIndex: isConnected ? 20 : 1,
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
