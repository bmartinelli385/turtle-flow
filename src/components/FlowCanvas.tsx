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
import { Cable, ListFilter, X } from 'lucide-react';
import {
  analyzeSystem,
  applyHighlightState,
  buildFlowGraph,
  buildUtilizationGraph,
  type TurtleEdge,
  type TurtleNode,
} from '../lib/graph';
import { layoutWithElk } from '../lib/layout';
import type {
  ConnectorDraft,
  ConnectorSource,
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
  connectorMode: boolean;
  selectedProcessId: string | null;
  utilSelectedIds: string[];
  utilShowAllCategory: boolean;
  utilCategory: UtilCategoryFilter;
  onChangeShowMode: (mode: NodeShowMode) => void;
  onToggleHeatmap: () => void;
  onToggleConnector: () => void;
  onOpenConnectorModal: (draft: ConnectorDraft) => void;
  onDeleteManualLink: (manualLinkId: string) => void;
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
  connectorMode,
  selectedProcessId,
  utilSelectedIds,
  utilShowAllCategory,
  utilCategory,
  onChangeShowMode,
  onToggleHeatmap,
  onToggleConnector,
  onOpenConnectorModal,
  onDeleteManualLink,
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
  const [connectorSource, setConnectorSource] = useState<ConnectorSource | null>(null);

  const layoutRunIdRef = useRef(0);
  const selectedIdRef = useRef(selectedProcessId);
  selectedIdRef.current = selectedProcessId;

  const heatmapRef = useRef(heatmapEnabled);
  heatmapRef.current = heatmapEnabled;

  const connectorModeRef = useRef(connectorMode);
  connectorModeRef.current = connectorMode;

  const connectorSourceRef = useRef(connectorSource);
  connectorSourceRef.current = connectorSource;

  const edgesRef = useRef<TurtleEdge[]>([]);
  edgesRef.current = edges;

  // Clear pending source when leaving connector mode or switching to utilization mode
  useEffect(() => {
    if (!connectorMode || mode !== 'flow') {
      setConnectorSource(null);
    }
  }, [connectorMode, mode]);

  // Escape cancels connector selection or exits connector mode
  useEffect(() => {
    if (!connectorMode) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (connectorSourceRef.current) {
          setConnectorSource(null);
        } else {
          onToggleConnector();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [connectorMode, onToggleConnector]);

  const handleConnectorPickOutput = useCallback(
    (processId: string, outputId: string) => {
      setConnectorSource({ processId, outputId, createNewOutput: false });
      const proc = system.processes.find((p) => p.id === processId);
      const outItem = system.catalog.find((c) => c.id === outputId);
      if (proc && outItem) {
        onNotify(
          `Connecting from ${proc.code} · "${outItem.name}" — now pick a target input or + Add input`,
        );
      }
    },
    [system.processes, system.catalog, onNotify],
  );

  const handleConnectorPickInput = useCallback(
    (targetProcessId: string, targetInputId: string) => {
      const src = connectorSourceRef.current;
      if (!src) return;
      if (src.processId === targetProcessId) {
        onNotify('Cannot connect a process to itself');
        return;
      }
      onOpenConnectorModal({
        sourceProcessId: src.processId,
        sourceOutputId: src.outputId,
        createNewOutput: src.createNewOutput,
        targetProcessId,
        targetInputId,
        createNewInput: false,
      });
      setConnectorSource(null);
    },
    [onOpenConnectorModal, onNotify],
  );

  const handleConnectorPickNewOutput = useCallback(
    (processId: string) => {
      const proc = system.processes.find((p) => p.id === processId);
      if (connectorModeRef.current) {
        setConnectorSource({ processId, createNewOutput: true });
        if (proc) {
          onNotify(
            `Creating new output from ${proc.code} — now pick a target process, existing input, or + Add input`,
          );
        }
        return;
      }
      onOpenConnectorModal({
        sourceProcessId: processId,
        createNewOutput: true,
        createNewInput: true,
      });
    },
    [system.processes, onOpenConnectorModal, onNotify],
  );

  const handleConnectorPickNewInput = useCallback(
    (targetProcessId: string) => {
      const src = connectorSourceRef.current;
      if (connectorModeRef.current && src) {
        if (src.processId === targetProcessId) {
          onNotify('Cannot connect a process to itself');
          return;
        }
        onOpenConnectorModal({
          sourceProcessId: src.processId,
          sourceOutputId: src.outputId,
          createNewOutput: src.createNewOutput,
          targetProcessId,
          createNewInput: true,
        });
        setConnectorSource(null);
        return;
      }
      onOpenConnectorModal({
        targetProcessId,
        createNewOutput: true,
        createNewInput: true,
      });
    },
    [onOpenConnectorModal, onNotify],
  );

  const callbacks = useMemo(
    () => ({
      onOpenTurtle: onOpenFullTurtle,
      onJumpUtilization,
      onConnectorPickOutput: handleConnectorPickOutput,
      onConnectorPickInput: handleConnectorPickInput,
      onConnectorPickNewOutput: handleConnectorPickNewOutput,
      onConnectorPickNewInput: handleConnectorPickNewInput,
      onDeleteManualLink,
    }),
    [
      onOpenFullTurtle,
      onJumpUtilization,
      handleConnectorPickOutput,
      handleConnectorPickInput,
      handleConnectorPickNewOutput,
      handleConnectorPickNewInput,
      onDeleteManualLink,
    ],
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
        const withConnector = highlighted.nodes.map(
          (node) =>
            ({
              ...node,
              data: {
                ...node.data,
                connectorMode: connectorModeRef.current,
                connectorSource: connectorSourceRef.current,
              },
            }) as TurtleNode,
        );
        edgesRef.current = highlighted.edges;
        setNodes(withConnector);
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
              connectorMode: mode === 'flow' && connectorMode,
              connectorSource: mode === 'flow' ? connectorSource : null,
            },
          }) as TurtleNode,
      ),
    );
  }, [heatmapEnabled, connectorMode, connectorSource, mode, setNodes]);

  useEffect(() => {
    const activeSelection = mode === 'flow' ? selectedProcessId : null;
    const currentEdges = edgesRef.current;
    const isUtil = mode === 'utilization';

    setNodes(
      (prevNodes) =>
        applyHighlightState(prevNodes, currentEdges, activeSelection, hoveredNodeId, isUtil).nodes,
    );
    setEdges(
      (prevEdges) =>
        applyHighlightState([], prevEdges, activeSelection, hoveredNodeId, isUtil).edges,
    );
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
        return;
      }

      if (mode === 'flow' && connection.source && connection.target) {
        if (connection.source === connection.target) {
          onNotify('Cannot connect a process to itself');
          return;
        }
        const createNewOutput = connection.sourceHandle === 'out-new';
        const createNewInput = connection.targetHandle === 'in-new';
        const sourceOutputId =
          !createNewOutput && connection.sourceHandle?.startsWith('out-')
            ? connection.sourceHandle.slice(4)
            : undefined;
        const targetInputId =
          !createNewInput && connection.targetHandle?.startsWith('in-')
            ? connection.targetHandle.slice(3)
            : undefined;

        onOpenConnectorModal({
          sourceProcessId: connection.source,
          sourceOutputId,
          createNewOutput,
          targetProcessId: connection.target,
          targetInputId,
          createNewInput,
        });
      }
    },
    [mode, onConnectUtilization, onOpenConnectorModal, onNotify],
  );

  const { catalogMap } = useMemo(() => analyzeSystem(system), [system]);
  const sourceProcObj = connectorSource
    ? system.processes.find((p) => p.id === connectorSource.processId)
    : null;
  const sourceOutObj = connectorSource?.outputId ? catalogMap[connectorSource.outputId] : null;

  return (
    <div className="tf-canvas-wrap">
      <FlowSvgDefs />

      {mode === 'flow' && connectorMode && (
        <div className="tf-connector-banner" role="status">
          <Cable size={14} style={{ color: '#c084fc', flexShrink: 0 }} />
          <div style={{ fontSize: 12, lineHeight: 1.35 }}>
            {sourceProcObj ? (
              <>
                <strong>From {sourceProcObj.code}</strong>
                {connectorSource?.createNewOutput
                  ? ' · + New Output'
                  : sourceOutObj
                    ? ` · ${sourceOutObj.name}`
                    : ''}{' '}
                → Click a target <strong>Input</strong>, <strong>+ Add input</strong>, or process
              </>
            ) : (
              <>
                <strong>Connector Tool:</strong> Click an existing <strong>Output</strong> or{' '}
                <strong>+ Add output</strong> (or drag any dot / <strong>+</strong> handle) to
                weave connections
              </>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
            <button
              type="button"
              className="tf-btn"
              style={{ padding: '4px 8px' }}
              onClick={() =>
                onOpenConnectorModal({
                  sourceProcessId: connectorSource?.processId ?? selectedProcessId ?? undefined,
                  sourceOutputId: connectorSource?.outputId,
                  createNewOutput: connectorSource?.createNewOutput,
                })
              }
            >
              <ListFilter size={12} />
              <span>Pick from List</span>
            </button>
            <button
              type="button"
              className="tf-icon-btn"
              title="Exit Connector Tool (Esc)"
              onClick={onToggleConnector}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {heatmapEnabled && (
        <div className="tf-heatmap-overlay" style={{ top: mode === 'flow' && connectorMode ? 60 : 12 }}>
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
          if (node.id.startsWith('hub::')) return;

          if (mode === 'flow' && connectorMode) {
            if (!connectorSource) {
              const proc = system.processes.find((p) => p.id === node.id);
              setConnectorSource({
                processId: node.id,
                outputId: proc?.outputs[0],
                createNewOutput: !proc?.outputs.length,
              });
              if (proc) {
                onNotify(`Selected source ${proc.code} — now click a target process or input row`);
              }
              return;
            }
            if (connectorSource.processId === node.id) {
              setConnectorSource(null);
              return;
            }
            onOpenConnectorModal({
              sourceProcessId: connectorSource.processId,
              sourceOutputId: connectorSource.outputId,
              createNewOutput: connectorSource.createNewOutput,
              targetProcessId: node.id,
            });
            setConnectorSource(null);
            return;
          }

          onSelectProcess(node.id);
        }}
        onNodeDoubleClick={(_, node) => {
          if (!node.id.startsWith('hub::') && !connectorMode) {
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
        connectorMode={connectorMode}
        onChangeShowMode={onChangeShowMode}
        onToggleHeatmap={onToggleHeatmap}
        onToggleConnector={onToggleConnector}
        onTidyUp={() => void handleTidyUp()}
      />
    </div>
  );
}
