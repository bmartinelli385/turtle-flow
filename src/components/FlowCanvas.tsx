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
  type FinalConnectionState,
  type NodeTypes,
  type Viewport,
} from '@xyflow/react';
import { Cable, ListFilter, X } from 'lucide-react';
import {
  analyzeSystem,
  applyHighlightState,
  buildFlowGraph,
  buildUtilizationGraph,
  outputHandleId,
  type TurtleEdge,
  type TurtleNode,
} from '../lib/graph';
import { layoutWithElk } from '../lib/layout';
import type {
  AutoLinkDeleteDraft,
  ConnectorDraft,
  ConnectorSource,
  NodeShowMode,
  ProcessSystem,
  UtilCategoryFilter,
  WorkspaceMode,
} from '../types/turtle';
import { AnimatedFlowEdge, FlowSvgDefs } from './AnimatedFlowEdge';
import { ConnectorKey } from './ConnectorKey';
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

function extractPositionMap(list: TurtleNode[]): Record<string, { x: number; y: number }> {
  const map: Record<string, { x: number; y: number }> = {};
  for (const n of list) {
    map[n.id] = { x: n.position.x, y: n.position.y };
  }
  return map;
}

function mergePreservedPositions(
  freshNodes: TurtleNode[],
  freshEdges: TurtleEdge[],
  existingPosMap: Record<string, { x: number; y: number }>,
): TurtleNode[] {
  const placed: Record<string, { x: number; y: number }> = { ...existingPosMap };
  const existingCoords = Object.values(existingPosMap);

  let maxX = 0;
  let avgY = 120;
  if (existingCoords.length > 0) {
    maxX = Math.max(...existingCoords.map((p) => p.x));
    avgY = existingCoords.reduce((acc, p) => acc + p.y, 0) / existingCoords.length;
  }

  const isOccupied = (x: number, y: number) =>
    Object.values(placed).some((p) => Math.abs(p.x - x) < 280 && Math.abs(p.y - y) < 160);

  return freshNodes.map((node) => {
    const known = existingPosMap[node.id];
    if (known) {
      return { ...node, position: { x: known.x, y: known.y } };
    }

    // Place newly added or newly un-hidden node neatly without moving existing nodes
    const incomingEdge = freshEdges.find((e) => e.target === node.id && placed[e.source]);
    let candidateX = incomingEdge ? placed[incomingEdge.source].x + 440 : maxX + 440;
    let candidateY = incomingEdge ? placed[incomingEdge.source].y : Math.round(avgY);

    let guard = 0;
    while (isOccupied(candidateX, candidateY) && guard < 12) {
      candidateY += 200;
      guard += 1;
    }

    placed[node.id] = { x: candidateX, y: candidateY };
    maxX = Math.max(maxX, candidateX);

    return { ...node, position: { x: candidateX, y: candidateY } };
  });
}

interface FlowCanvasProps {
  projectId: string;
  system: ProcessSystem;
  mode: WorkspaceMode;
  showMode: NodeShowMode;
  shellFlowchartMode: boolean;
  heatmapEnabled: boolean;
  connectorMode: boolean;
  selectedProcessId: string | null;
  utilSelectedIds: string[];
  utilShowAllCategory: boolean;
  utilCategory: UtilCategoryFilter;
  getSavedFlowState: (projectId: string) => {
    viewport?: Viewport;
    positions?: Record<string, { x: number; y: number }>;
  };
  onSaveFlowViewport: (projectId: string, viewport: Viewport) => void;
  onSaveFlowPositions: (
    projectId: string,
    positions: Record<string, { x: number; y: number }>,
  ) => void;
  onChangeShowMode: (mode: NodeShowMode) => void;
  onToggleShellFlowchartMode: () => void;
  onToggleHeatmap: () => void;
  onToggleConnector: () => void;
  onOpenConnectorModal: (draft: ConnectorDraft) => void;
  onDeleteManualLink: (manualLinkId: string) => void;
  onRequestDeleteAutoLink: (draft: AutoLinkDeleteDraft) => void;
  onSelectProcess: (processId: string) => void;
  onOpenFullTurtle: (processId: string) => void;
  onDeleteProcess: (processId: string) => void;
  onJumpUtilization: (itemId: string) => void;
  onConnectUtilization: (itemId: string, processId: string) => void;
  onNotify: (message: string) => void;
}

export function FlowCanvas({
  projectId,
  system,
  mode,
  showMode,
  shellFlowchartMode,
  heatmapEnabled,
  connectorMode,
  selectedProcessId,
  utilSelectedIds,
  utilShowAllCategory,
  utilCategory,
  getSavedFlowState,
  onSaveFlowViewport,
  onSaveFlowPositions,
  onChangeShowMode,
  onToggleShellFlowchartMode,
  onToggleHeatmap,
  onToggleConnector,
  onOpenConnectorModal,
  onDeleteManualLink,
  onRequestDeleteAutoLink,
  onSelectProcess,
  onOpenFullTurtle,
  onDeleteProcess,
  onJumpUtilization,
  onConnectUtilization,
  onNotify,
}: FlowCanvasProps) {
  const { fitView, setViewport, getViewport } = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<TurtleNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<TurtleEdge>([]);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [connectorSource, setConnectorSource] = useState<ConnectorSource | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [connectorKeyOpen, setConnectorKeyOpen] = useState(true);

  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const layoutRunIdRef = useRef(0);
  const fitTimerRef = useRef<number | null>(null);
  const lastContextKeyRef = useRef<string | null>(null);
  const lastShowModeRef = useRef<NodeShowMode>(showMode);
  const lastFlowchartModeRef = useRef<boolean>(shellFlowchartMode);
  const initialViewportRef = useRef<Viewport | undefined>(
    mode === 'flow' ? getSavedFlowState(projectId).viewport : undefined,
  );
  const hasFittedOrMovedRef = useRef(Boolean(initialViewportRef.current));

  const selectedIdRef = useRef(selectedProcessId);
  selectedIdRef.current = selectedProcessId;

  const heatmapRef = useRef(heatmapEnabled);
  heatmapRef.current = heatmapEnabled;

  const connectorModeRef = useRef(connectorMode);
  connectorModeRef.current = connectorMode;

  const connectorSourceRef = useRef(connectorSource);
  connectorSourceRef.current = connectorSource;

  const nodesRef = useRef<TurtleNode[]>([]);
  nodesRef.current = nodes;

  const edgesRef = useRef<TurtleEdge[]>([]);
  edgesRef.current = edges;

  // Save current Process Flow viewport when unmounting or leaving flow mode
  useEffect(() => {
    if (mode !== 'flow') return;
    return () => {
      if (hasFittedOrMovedRef.current) {
        onSaveFlowViewport(projectId, getViewport());
      }
    };
  }, [mode, projectId, getViewport, onSaveFlowViewport]);

  // Clear pending fit timer on unmount
  useEffect(() => {
    return () => {
      if (fitTimerRef.current !== null) {
        window.clearTimeout(fitTimerRef.current);
      }
    };
  }, []);

  // Clear pending wire when switching to utilization mode
  useEffect(() => {
    if (mode !== 'flow') {
      setConnectorSource(null);
      setPointerPos(null);
    }
  }, [mode]);

  // Clear pending wire if user explicitly toggles connectorMode off while no standalone wire is active
  useEffect(() => {
    if (!connectorMode) {
      setConnectorSource(null);
      setPointerPos(null);
    }
  }, [connectorMode]);

  // Escape cancels active connector wire or exits connector mode
  useEffect(() => {
    if (!connectorMode && !connectorSource) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (connectorSourceRef.current) {
          setConnectorSource(null);
          setPointerPos(null);
        } else if (connectorModeRef.current) {
          onToggleConnector();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [connectorMode, connectorSource, onToggleConnector]);

  // Compute the live wire start coordinates from the source handle DOM element
  const getSourceHandleAnchor = useCallback((): { x: number; y: number } | null => {
    const src = connectorSourceRef.current;
    const wrap = canvasWrapRef.current;
    if (!src || !wrap) return null;

    const handleId = src.createNewOutput
      ? 'out-new'
      : src.outputId
        ? outputHandleId(src.outputId)
        : 'shell-out';

    const handleEl =
      wrap.querySelector(
        `.react-flow__handle[data-nodeid="${CSS.escape(src.processId)}"][data-handleid="${CSS.escape(handleId)}"]`,
      ) ??
      wrap.querySelector(
        `.react-flow__handle[data-nodeid="${CSS.escape(src.processId)}"][data-handleid="shell-out"]`,
      );

    if (!handleEl) return null;
    const wrapRect = wrap.getBoundingClientRect();
    const hRect = handleEl.getBoundingClientRect();
    return {
      x: hRect.left - wrapRect.left + hRect.width / 2,
      y: hRect.top - wrapRect.top + hRect.height / 2,
    };
  }, []);

  const startLiveWire = useCallback((nextSource: ConnectorSource) => {
    setConnectorSource(nextSource);
    // Initialize pointer right at the anchor so there is no jump before mouse moves
    requestAnimationFrame(() => {
      const wrap = canvasWrapRef.current;
      if (!wrap) return;
      const handleId = nextSource.createNewOutput
        ? 'out-new'
        : nextSource.outputId
          ? outputHandleId(nextSource.outputId)
          : 'shell-out';
      const el = wrap.querySelector(
        `.react-flow__handle[data-nodeid="${CSS.escape(nextSource.processId)}"][data-handleid="${CSS.escape(handleId)}"]`,
      );
      if (el) {
        const wr = wrap.getBoundingClientRect();
        const hr = el.getBoundingClientRect();
        setPointerPos({
          x: hr.left - wr.left + hr.width / 2 + 28,
          y: hr.top - wr.top + hr.height / 2,
        });
      }
    });
  }, []);

  const handleConnectorPickOutput = useCallback(
    (processId: string, outputId: string) => {
      startLiveWire({ processId, outputId, createNewOutput: false });
      const proc = system.processes.find((p) => p.id === processId);
      const outItem = system.catalog.find((c) => c.id === outputId);
      if (proc && outItem) {
        onNotify(
          `Run connector from ${proc.code} · "${outItem.name}" to the destination process or input`,
        );
      }
    },
    [system.processes, system.catalog, onNotify, startLiveWire],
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
      setPointerPos(null);
    },
    [onOpenConnectorModal, onNotify],
  );

  const handleConnectorPickNewOutput = useCallback(
    (processId: string) => {
      const proc = system.processes.find((p) => p.id === processId);
      // Always start a live connector wire first so the user runs it to the target process,
      // THEN the modal pops up to name the Output & Input!
      startLiveWire({ processId, createNewOutput: true });
      if (proc) {
        onNotify(
          `Run connector from ${proc.code} to the destination process or input (Esc to cancel)`,
        );
      }
    },
    [system.processes, onNotify, startLiveWire],
  );

  const handleConnectorPickNewInput = useCallback(
    (targetProcessId: string) => {
      const src = connectorSourceRef.current;
      if (src) {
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
        setPointerPos(null);
        return;
      }
      onNotify(
        'Select or drag a source process Output (or + Add output) first, then click here to complete the connection',
      );
    },
    [onOpenConnectorModal, onNotify],
  );

  const callbacks = useMemo(
    () => ({
      onOpenTurtle: onOpenFullTurtle,
      onDeleteProcess,
      onJumpUtilization,
      onConnectorPickOutput: handleConnectorPickOutput,
      onConnectorPickInput: handleConnectorPickInput,
      onConnectorPickNewOutput: handleConnectorPickNewOutput,
      onConnectorPickNewInput: handleConnectorPickNewInput,
      onDeleteManualLink,
      onRequestDeleteAutoLink,
      onHoverEdge: setHoveredEdgeId,
    }),
    [
      onOpenFullTurtle,
      onDeleteProcess,
      onJumpUtilization,
      handleConnectorPickOutput,
      handleConnectorPickInput,
      handleConnectorPickNewOutput,
      handleConnectorPickNewInput,
      onDeleteManualLink,
      onRequestDeleteAutoLink,
    ],
  );

  const rebuildGraph = useCallback(
    async (options?: { forceRelayout?: boolean; forceFit?: boolean }) => {
      const runId = ++layoutRunIdRef.current;
      const contextKey =
        mode === 'flow'
          ? `flow::${projectId}`
          : `util::${projectId}::${utilCategory}::${utilShowAllCategory}::${utilSelectedIds.join(',')}`;

      const isContextChange = lastContextKeyRef.current !== contextKey;
      const isShowModeChange =
        mode === 'flow' &&
        lastContextKeyRef.current === contextKey &&
        (lastShowModeRef.current !== showMode ||
          (showMode === 'SHELL_ONLY' && lastFlowchartModeRef.current !== shellFlowchartMode));

      const scheduleFit = (duration = 240) => {
        if (fitTimerRef.current !== null) {
          window.clearTimeout(fitTimerRef.current);
        }
        fitTimerRef.current = window.setTimeout(() => {
          fitTimerRef.current = null;
          fitView({ padding: 0.16, duration });
        }, 40);
      };

      if (mode === 'flow') {
        const graph = buildFlowGraph(
          system,
          showMode,
          callbacks,
          heatmapRef.current,
          shellFlowchartMode,
        );
        const saved = getSavedFlowState(projectId);
        const livePosMap = !isContextChange ? extractPositionMap(nodesRef.current) : {};
        const existingPosMap = { ...(saved.positions ?? {}), ...livePosMap };
        const hasExistingPositions = Object.keys(existingPosMap).length > 0;

        const shouldRunElk =
          Boolean(options?.forceRelayout) || !hasExistingPositions || isShowModeChange;

        const positioned = shouldRunElk
          ? await layoutWithElk(graph.nodes, graph.edges)
          : mergePreservedPositions(graph.nodes, graph.edges, existingPosMap);

        if (runId !== layoutRunIdRef.current) return;

        const highlighted = applyHighlightState(
          positioned,
          graph.edges,
          selectedIdRef.current,
          null,
          false,
          null,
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

        lastContextKeyRef.current = contextKey;
        lastShowModeRef.current = showMode;
        lastFlowchartModeRef.current = shellFlowchartMode;
        nodesRef.current = withConnector;
        edgesRef.current = highlighted.edges;
        onSaveFlowPositions(projectId, extractPositionMap(withConnector));
        setHoveredEdgeId(null);
        setNodes(withConnector);
        setEdges(highlighted.edges);

        if (options?.forceFit) {
          scheduleFit(260);
        } else if (isContextChange) {
          if (saved.viewport) {
            if (fitTimerRef.current !== null) {
              window.clearTimeout(fitTimerRef.current);
              fitTimerRef.current = null;
            }
            setViewport(saved.viewport, { duration: 0 });
          } else {
            scheduleFit(240);
          }
        }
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

        lastContextKeyRef.current = contextKey;
        nodesRef.current = graph.nodes;
        edgesRef.current = graph.edges;
        setHoveredEdgeId(null);
        setNodes(graph.nodes);
        setEdges(graph.edges);

        if (options?.forceFit || isContextChange) {
          scheduleFit(240);
        }
      }
    },
    [
      projectId,
      mode,
      system,
      showMode,
      shellFlowchartMode,
      callbacks,
      utilSelectedIds,
      utilShowAllCategory,
      utilCategory,
      getSavedFlowState,
      onSaveFlowPositions,
      setNodes,
      setEdges,
      fitView,
      setViewport,
    ],
  );

  useEffect(() => {
    void rebuildGraph();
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
        applyHighlightState(
          prevNodes,
          currentEdges,
          activeSelection,
          hoveredNodeId,
          isUtil,
          hoveredEdgeId,
        ).nodes,
    );
    setEdges(
      (prevEdges) =>
        applyHighlightState(
          [],
          prevEdges,
          activeSelection,
          hoveredNodeId,
          isUtil,
          hoveredEdgeId,
        ).edges,
    );
  }, [hoveredNodeId, hoveredEdgeId, selectedProcessId, mode, setNodes, setEdges]);

  const handleTidyUp = useCallback(async () => {
    if (mode === 'utilization') {
      await rebuildGraph({ forceFit: true });
      onNotify('Re-aligned Utilization Connection Graph');
      return;
    }

    const laidOut = await layoutWithElk(nodes, edges);
    nodesRef.current = laidOut;
    onSaveFlowPositions(projectId, extractPositionMap(laidOut));
    setNodes(laidOut);
    if (fitTimerRef.current !== null) {
      window.clearTimeout(fitTimerRef.current);
    }
    fitTimerRef.current = window.setTimeout(() => {
      fitTimerRef.current = null;
      fitView({ padding: 0.16, duration: 260 });
    }, 30);
    onNotify('Auto-arranged process flow with ELK');
  }, [projectId, mode, nodes, edges, onSaveFlowPositions, setNodes, fitView, rebuildGraph, onNotify]);

  // Exact handle-to-handle drag drop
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

  // Forgiving drag drop: allow dropping a dragged output connector wire anywhere on a target process card or input row!
  const handleConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent, connectionState: FinalConnectionState) => {
      if (mode !== 'flow' || connectionState.isValid || !connectionState.fromNode) return;

      const sourceNodeId = connectionState.fromNode.id;
      const fromHandleId = connectionState.fromHandle?.id ?? '';
      // Only handle drags started from an output handle
      if (connectionState.fromHandle?.type !== 'source') return;

      const point =
        'changedTouches' in event && event.changedTouches.length > 0
          ? event.changedTouches[0]
          : (event as MouseEvent);
      const targetEl = document.elementFromPoint(point.clientX, point.clientY);
      if (!targetEl) return;

      const nodeWrapper = targetEl.closest('.react-flow__node') as HTMLElement | null;
      const targetNodeId = nodeWrapper?.dataset.id;
      if (!targetNodeId || targetNodeId === sourceNodeId || targetNodeId.startsWith('hub::')) {
        return;
      }

      const existingInputRow = targetEl.closest('[data-input-id]') as HTMLElement | null;
      const droppedInputId = existingInputRow?.dataset.inputId;
      const droppedNewInput = Boolean(targetEl.closest('[data-input-new]'));

      const createNewOutput = fromHandleId === 'out-new';
      const sourceOutputId =
        !createNewOutput && fromHandleId.startsWith('out-') ? fromHandleId.slice(4) : undefined;

      onOpenConnectorModal({
        sourceProcessId: sourceNodeId,
        sourceOutputId,
        createNewOutput,
        targetProcessId: targetNodeId,
        targetInputId: droppedInputId,
        // If dropped directly on the target process card (not a specific existing input), default to creating/adding input
        createNewInput: droppedNewInput || !droppedInputId,
      });
    },
    [mode, onOpenConnectorModal],
  );

  const { catalogMap } = useMemo(() => analyzeSystem(system), [system]);
  const sourceProcObj = connectorSource
    ? system.processes.find((p) => p.id === connectorSource.processId)
    : null;
  const sourceOutObj = connectorSource?.outputId ? catalogMap[connectorSource.outputId] : null;

  const showBanner = mode === 'flow' && (connectorMode || Boolean(connectorSource));
  const liveStart = connectorSource ? getSourceHandleAnchor() : null;
  const liveWirePath = useMemo(() => {
    if (!liveStart || !pointerPos) return null;
    const dx = Math.max(60, Math.abs(pointerPos.x - liveStart.x) * 0.5);
    return `M ${liveStart.x} ${liveStart.y} C ${liveStart.x + dx} ${liveStart.y}, ${pointerPos.x - dx} ${pointerPos.y}, ${pointerPos.x} ${pointerPos.y}`;
  }, [liveStart, pointerPos]);

  return (
    <div
      ref={canvasWrapRef}
      className="tf-canvas-wrap"
      onMouseMove={
        connectorSource
          ? (e) => {
              const rect = canvasWrapRef.current?.getBoundingClientRect();
              if (!rect) return;
              setPointerPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
            }
          : undefined
      }
    >
      <FlowSvgDefs />

      {liveWirePath && pointerPos && (
        <svg className="tf-live-wire-svg" aria-hidden="true">
          <path
            d={liveWirePath}
            fill="none"
            stroke="#60a5fa"
            strokeWidth={2.5}
            strokeDasharray="7 5"
            strokeLinecap="round"
            className="tf-edge-dashed-moving"
          />
          <circle cx={pointerPos.x} cy={pointerPos.y} r={5} fill="#60a5fa" />
        </svg>
      )}

      {showBanner && (
        <div className="tf-connector-banner" role="status">
          <Cable size={14} style={{ color: '#60a5fa', flexShrink: 0 }} />
          <div style={{ fontSize: 12, lineHeight: 1.35 }}>
            {sourceProcObj ? (
              <>
                <strong>Connecting from {sourceProcObj.code}</strong>
                {connectorSource?.createNewOutput
                  ? ' · + New Output'
                  : sourceOutObj
                    ? ` · ${sourceOutObj.name}`
                    : ''}{' '}
                → Click the destination <strong>Process</strong>, existing <strong>Input</strong>,
                or <strong>+ Add input</strong> (Esc to cancel)
              </>
            ) : (
              <>
                <strong>Connector Tool:</strong> Click an existing <strong>Output</strong> or{' '}
                <strong>+ Add output</strong> (or drag any output dot / <strong>+</strong> handle)
                to run a connector to its destination
              </>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
            <button
              type="button"
              className="tf-btn"
              style={{ padding: '4px 8px' }}
              onClick={() => {
                onOpenConnectorModal({
                  sourceProcessId: connectorSource?.processId ?? selectedProcessId ?? undefined,
                  sourceOutputId: connectorSource?.outputId,
                  createNewOutput: connectorSource?.createNewOutput,
                });
                setConnectorSource(null);
                setPointerPos(null);
              }}
            >
              <ListFilter size={12} />
              <span>Pick from List</span>
            </button>
            <button
              type="button"
              className="tf-icon-btn"
              title="Cancel connector (Esc)"
              onClick={() => {
                if (connectorSource) {
                  setConnectorSource(null);
                  setPointerPos(null);
                } else {
                  onToggleConnector();
                }
              }}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {heatmapEnabled && (
        <div className="tf-heatmap-overlay" style={{ top: showBanner ? 60 : 12 }}>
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
        onConnectEnd={handleConnectEnd}
        connectionLineStyle={{ stroke: '#60a5fa', strokeWidth: 2.5, strokeDasharray: '7 5' }}
        onPaneClick={() => {
          if (connectorSource) {
            setConnectorSource(null);
            setPointerPos(null);
          }
        }}
        onNodeMouseEnter={(_, node) => setHoveredNodeId(node.id)}
        onNodeMouseLeave={() => setHoveredNodeId(null)}
        onEdgeMouseEnter={(_, edge) => setHoveredEdgeId(edge.id)}
        onEdgeMouseLeave={() => setHoveredEdgeId(null)}
        onNodeClick={(_, node) => {
          if (node.id.startsWith('hub::')) return;

          // If a live connector wire is currently being run, clicking ANY other process completes it!
          if (mode === 'flow' && connectorSource) {
            if (connectorSource.processId === node.id) {
              setConnectorSource(null);
              setPointerPos(null);
              return;
            }
            onOpenConnectorModal({
              sourceProcessId: connectorSource.processId,
              sourceOutputId: connectorSource.outputId,
              createNewOutput: connectorSource.createNewOutput,
              targetProcessId: node.id,
              createNewInput: true,
            });
            setConnectorSource(null);
            setPointerPos(null);
            return;
          }

          if (mode === 'flow' && connectorMode) {
            const proc = system.processes.find((p) => p.id === node.id);
            startLiveWire({
              processId: node.id,
              outputId: proc?.outputs[0],
              createNewOutput: !proc?.outputs.length,
            });
            if (proc) {
              onNotify(
                `Run connector from ${proc.code} to the destination process or input`,
              );
            }
            return;
          }

          onSelectProcess(node.id);
        }}
        onNodeDoubleClick={(_, node) => {
          if (!node.id.startsWith('hub::') && !connectorMode && !connectorSource) {
            onOpenFullTurtle(node.id);
          }
        }}
        onMoveEnd={(_, viewport) => {
          if (mode === 'flow') {
            hasFittedOrMovedRef.current = true;
            onSaveFlowViewport(projectId, viewport);
          }
        }}
        onNodeDragStop={(_, draggedNode) => {
          if (mode !== 'flow') return;
          const nextPositions = {
            ...extractPositionMap(nodesRef.current),
            [draggedNode.id]: { x: draggedNode.position.x, y: draggedNode.position.y },
          };
          onSaveFlowPositions(projectId, nextPositions);
        }}
        defaultViewport={initialViewportRef.current}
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

      <ConnectorKey
        mode={mode}
        expanded={connectorKeyOpen}
        onToggle={() => setConnectorKeyOpen((prev) => !prev)}
      />

      <DiagramToolbar
        mode={mode}
        showMode={showMode}
        shellFlowchartMode={shellFlowchartMode}
        heatmapEnabled={heatmapEnabled}
        connectorMode={connectorMode || Boolean(connectorSource)}
        onChangeShowMode={onChangeShowMode}
        onToggleShellFlowchartMode={onToggleShellFlowchartMode}
        onToggleHeatmap={onToggleHeatmap}
        onToggleConnector={() => {
          if (connectorSource) {
            setConnectorSource(null);
            setPointerPos(null);
          } else {
            onToggleConnector();
          }
        }}
        onTidyUp={() => void handleTidyUp()}
      />
    </div>
  );
}
