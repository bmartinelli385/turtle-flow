import ELK from 'elkjs/lib/elk.bundled.js';
import type { TurtleEdge, TurtleNode } from './graph';

const elk = new ELK();

export async function layoutWithElk(nodes: TurtleNode[], edges: TurtleEdge[]): Promise<TurtleNode[]> {
  const hiddenNodes = nodes.filter((node) => node.hidden);
  const visibleNodes = nodes.filter((node) => !node.hidden);

  if (visibleNodes.length === 0) return nodes;

  const visibleIds = new Set(visibleNodes.map((node) => node.id));
  const visibleEdges = edges.filter((edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target));

  const graph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.layered.spacing.baseValue': '44',
      'elk.spacing.componentComponent': '72',
      'elk.layered.spacing.nodeNodeBetweenLayers': '140',
      'elk.layered.spacing.edgeNodeBetweenLayers': '64',
      'elk.layered.considerModelOrder.strategy': 'PREFER_EDGES',
      'elk.layered.mergeEdges': 'true',
    },
    children: visibleNodes.map((node) => ({
      id: node.id,
      width: node.measured?.width ?? 280,
      height: node.measured?.height ?? 160,
    })),
    edges: visibleEdges.map((edge) => ({
      id: edge.id,
      sources: [edge.source],
      targets: [edge.target],
    })),
  };

  try {
    const laidOut = await elk.layout(graph);
    if (!laidOut.children) return nodes;

    const positions = new Map(
      laidOut.children.map((child) => [child.id, { x: child.x ?? 0, y: child.y ?? 0 }]),
    );

    const updatedVisible = visibleNodes.map((node) => ({
      ...node,
      position: positions.get(node.id) ?? node.position,
    }));

    return [...hiddenNodes, ...updatedVisible];
  } catch {
    return nodes;
  }
}
