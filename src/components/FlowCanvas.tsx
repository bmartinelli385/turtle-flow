import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type EdgeTypes,
  type NodeTypes,
} from '@xyflow/react';
import {
  applyHighlightState,
  buildFlowGraph,
  buildUtilizationGraph,
  type TurtleEdge,
  type TurtleNode,
} from '../lib/graph';
import { layoutWithElk } from '../lib/layout';
import type {
  NodeShowMode,
  ProcessSystem,
  UtilCategoryFilter,
  WorkspaceMode,
} from '../types/turtle';
import { AnimatedFlowEdge, FlowSvgDefs } from './AnimatedFlowEdge';
import { DiagramToolbar } from './DiagramToolbar';
import { HeatmapLegend } from './HeatmapLegend';
import { ProcessTurtleNode } from './ProcessTurtleNode';
import { ResourceHubNode } from './ResourceHubNode';

const NODE_TYPES: NodeTypes = {
  processTurtle: ProcessTurtleNode,
  resourceHub: ResourceHubNode,
};

const EDGE_TYPES: EdgeTypes = {
  animatedFlow: AnimatedFlowEdge,
};

interface FlowCanvasProps {
  system: ProcessSystem;
  mode: WorkspaceMode;
  showMode: NodeShowMode;
  heatmapEnabled: boolean;
  selectedProcessId: string | null;
  utilSelectedIds: string[];
  utilShowAllCategory: boolean;
  utilCategory: UtilCategoryFilter;
  onChangeShowMode: (mode: NodeShowMode) => void;
  onToggleHeatmap: () => void;
  onSelectProcess: (processId: string) => void;
  onOpenFullTurtle: (processId: string) => void;
  onJumpUtilization: (itemId: string) => void;
  onConnectUtilization: (itemId: string, processId: string) => void;
  onNotify: (message: string) => void;
}

export function FlowCanvas({
  system,
  mode,
  showMode,
  heatmapEnabled,
  selectedProcessId,
  utilSelectedIds,
  utilShowAllCategory,
  utilCategory,
  onChangeShowMode,
  onToggleHeatmap,
  onSelectProcess,
  onOpenFullTurtle,
  onJumpUtilization,
  onConnectUtilization,
  onNotify,
}: FlowCanvasProps) {
  const { fitView } = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<TurtleNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<TurtleEdge>([]);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const layoutRunIdRef = useRef(0);
  const selectedIdRef = useRef(selectedProcessId);
  selectedIdRef.current = selectedProcessId;

  const heatmapRef = useRef(heatmapEnabled);
  heatmapRef.current = heatmapEnabled;

  const edgesRef = useRef<TurtleEdge[]>([]);
  edgesRef.current = edges;

  const callbacks = useMemo(
    () => ({
      onOpenTurtle: onOpenFullTurtle,
      onJumpUtilization,
    }),
    [onOpenFullTurtle, onJumpUtilization],
  );

  const rebuildGraph = useCallback(
    async (runElk: boolean) => {
      const runId = ++layoutRunIdRef.current;

      if (mode === 'flow') {
        const graph = buildFlowGraph(system, showMode, callbacks, heatmapRef.current);
        const positioned = runElk ? await layoutWithElk(graph.nodes, graph.edges) : graph.nodes;
        if (runId !== layoutRunIdRef.current) return;

        const highlighted = applyHighlightState(
          positioned,
          graph.edges,
          selectedIdRef.current,
          null,
          false,
        );
        edgesRef.current = highlighted.edges;
        setNodes(highlighted.nodes);
        setEdges(highlighted.edges);
      } else {
        const graph = buildUtilizationGraph(
          system,
          utilSelectedIds,
          utilShowAllCategory,
          utilCategory,
          callbacks,
          heatmapRef.current,
        );
        if (runId !== layoutRunIdRef.current) return;

        edgesRef.current = graph.edges;
        setNodes(graph.nodes);
        setEdges(graph.edges);
      }

      setTimeout(() => {
        fitView({ padding: 0.16, duration: 240 });
      }, 40);
    },
    [
      mode,
      system,
      showMode,
      callbacks,
      utilSelectedIds,
      utilShowAllCategory,
      utilCategory,
      setNodes,
      setEdges,
      fitView,
    ],
  );

  useEffect(() => {
    void rebuildGraph(true);
  }, [rebuildGraph]);

  useEffect(() => {
    setNodes((prevNodes) =>
      prevNodes.map(
        (node) =>
          ({
            ...node,
            data: {
              ...node.data,
              heatmapEnabled,
            },
          }) as TurtleNode,
      ),
    );
  }, [heatmapEnabled, setNodes]);

  useEffect(() => {
    const activeSelection = mode === 'flow' ? selectedProcessId : null;
    const currentEdges = edgesRef.current;
    const isUtil = mode === 'utilization';

    setNodes((prevNodes) => applyHighlightState(prevNodes, currentEdges, activeSelection, hoveredNodeId, isUtil).nodes);
    setEdges((prevEdges) => applyHighlightState([], prevEdges, activeSelection, hoveredNodeId, isUtil).edges);
  }, [hoveredNodeId, selectedProcessId, mode, setNodes, setEdges]);

  const handleTidyUp = useCallback(async () => {
    if (mode === 'utilization') {
      await rebuildGraph(false);
      onNotify('Re-aligned Utilization Connection Graph');
      return;
    }

    const laidOut = await layoutWithElk(nodes, edges);
    setNodes(laidOut);
    setTimeout(() => fitView({ padding: 0.16, duration: 260 }), 30);
    onNotify('Auto-arranged process flow with ELK');
  }, [mode, nodes, edges, setNodes, fitView, rebuildGraph, onNotify]);

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (mode === 'utilization' && connection.source?.startsWith('hub::') && connection.target) {
        const itemId = connection.source.replace('hub::', '');
        onConnectUtilization(itemId, connection.target);
      }
    },
    [mode, onConnectUtilization],
  );

  return (
    <div className="tf-canvas-wrap">
      <FlowSvgDefs />
      {heatmapEnabled && (
        <div className="tf-heatmap-overlay">
          <HeatmapLegend />
        </div>
      )}
      <ReactFlow<TurtleNode, TurtleEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={handleConnect}
        onNodeMouseEnter={(_, node) => setHoveredNodeId(node.id)}
        onNodeMouseLeave={() => setHoveredNodeId(null)}
        onNodeClick={(_, node) => {
          if (!node.id.startsWith('hub::')) {
            onSelectProcess(node.id);
          }
        }}
        onNodeDoubleClick={(_, node) => {
          if (!node.id.startsWith('hub::')) {
            onOpenFullTurtle(node.id);
          }
        }}
        fitView
        minZoom={0.2}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1.2}
          color="color-mix(in srgb, var(--muted-foreground, #8b949e) 26%, transparent)"
        />
        <MiniMap
          pannable
          zoomable
          maskColor="rgba(13, 17, 23, 0.72)"
          style={{
            background: 'var(--card, #141922)',
            border: '1px solid var(--border, #262e3d)',
            borderRadius: 8,
          }}
          nodeColor={(node) => {
            const heat = node.data?.heatMetrics as { color?: { hex?: string } } | undefined;
            if (heatmapEnabled && heat?.color?.hex) {
              return heat.color.hex;
            }
            return node.id.startsWith('hub::')
              ? 'var(--chart-4, #34d399)'
              : 'var(--primary, #22c55e)';
          }}
        />
      </ReactFlow>

      <DiagramToolbar
        mode={mode}
        showMode={showMode}
        heatmapEnabled={heatmapEnabled}
        onChangeShowMode={onChangeShowMode}
        onToggleHeatmap={onToggleHeatmap}
        onTidyUp={() => void handleTidyUp()}
      />
    </div>
  );
}
