import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  useStore,
  type Connection,
  type EdgeTypes,
  type FinalConnectionState,
  type NodeTypes,
} from '@xyflow/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  ArrowUpDown,
  Cable,
  Maximize,
  Maximize2,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildGranularFlowchart,
  extractProcessIdFromGranularNodeId,
  GRANULAR_STAGE_NODE_TYPE,
  GRANULAR_STEP_NODE_TYPE,
  granularStepKey,
  parseGranularStepKey,
  type GranularFlowchartCallbacks,
  type GranularFlowchartEdge,
  type GranularFlowchartNode,
} from '../lib/granularFlowchart';
import type {
  AutoLinkDeleteDraft,
  ConnectorDraft,
  FlowchartOrientation,
  ProcessSystem,
} from '../types/turtle';
import { AnimatedFlowEdge, FlowSvgDefs } from './AnimatedFlowEdge';
import {
  GranularEditContext,
  GranularStageNode,
  GranularStepNode,
} from './GranularStepNode';

export interface GranularFlowchartViewProps {
  system: ProcessSystem;
  selectedProcessId: string | null;
  onSelectProcess: (processId: string) => void;
  onOpenFullTurtle: (processId: string) => void;
  onDeleteProcess: (processId: string) => void;
  onUpdateActivity: (processId: string, stepIndex: number, text: string) => void;
  onAddActivity: (processId: string, text: string, afterIndex?: number) => void;
  onDeleteActivity: (processId: string, stepIndex: number) => void;
  onMoveActivity: (processId: string, stepIndex: number, direction: -1 | 1) => void;
  onTransferActivityToProcess: (
    fromProcessId: string,
    stepIndex: number,
    toProcessId: string,
  ) => void;
  onOpenNewProcessModal: () => void;
  onOpenConnectorModal: (draft: ConnectorDraft) => void;
  onDeleteManualLink: (manualLinkId: string) => void;
  onRequestDeleteAutoLink: (draft: AutoLinkDeleteDraft) => void;
}

const NODE_TYPES: NodeTypes = {
  [GRANULAR_STAGE_NODE_TYPE]: GranularStageNode,
  [GRANULAR_STEP_NODE_TYPE]: GranularStepNode,
};

const EDGE_TYPES: EdgeTypes = {
  animatedFlow: AnimatedFlowEdge,
};

function GranularFlowchartInner({
  system,
  selectedProcessId,
  onSelectProcess,
  onOpenFullTurtle,
  onDeleteProcess,
  onUpdateActivity,
  onAddActivity,
  onDeleteActivity,
  onMoveActivity,
  onTransferActivityToProcess,
  onOpenNewProcessModal,
  onOpenConnectorModal,
  onDeleteManualLink,
  onRequestDeleteAutoLink,
}: GranularFlowchartViewProps) {
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  const zoom = useStore((state) => state.transform[2]);

  const [orientation, setOrientation] = useState<FlowchartOrientation>('LR');
  const [selectedStepKey, setSelectedStepKey] = useState<string | null>(null);
  const [editingStepKey, setEditingStepKey] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState<GranularFlowchartNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<GranularFlowchartEdge>([]);

  const systemRef = useRef(system);
  systemRef.current = system;

  const hasInitialFitRef = useRef(false);
  const lastOrientationRef = useRef<FlowchartOrientation>(orientation);
  const fitTimerRef = useRef<number | null>(null);

  const scheduleFit = useCallback(
    (duration = 240, delay = 60) => {
      if (fitTimerRef.current !== null) {
        window.clearTimeout(fitTimerRef.current);
      }
      fitTimerRef.current = window.setTimeout(() => {
        fitTimerRef.current = null;
        fitView({ padding: 0.16, minZoom: 0.05, duration });
      }, delay);
    },
    [fitView],
  );

  useEffect(() => {
    return () => {
      if (fitTimerRef.current !== null) {
        window.clearTimeout(fitTimerRef.current);
        fitTimerRef.current = null;
      }
      hasInitialFitRef.current = false;
    };
  }, []);

  // Validate selectedStepKey against current processes (handles deletes, undo/redo, project switch)
  const selectedStepInfo = useMemo(() => {
    const parsed = parseGranularStepKey(selectedStepKey);
    if (!parsed || parsed.stepIndex < 0) return null;
    const process = system.processes.find((p) => p.id === parsed.processId && !p.hidden);
    if (!process) return null;
    if (parsed.stepIndex >= process.activities.length) return null;
    return {
      stepKey: selectedStepKey!,
      process,
      stepIndex: parsed.stepIndex,
      text: process.activities[parsed.stepIndex],
    };
  }, [selectedStepKey, system.processes]);

  const validSelectedStepKey = selectedStepInfo?.stepKey ?? null;

  // If the user selects a different process in the sidebar, clear stale step selection
  useEffect(() => {
    const parsed = parseGranularStepKey(selectedStepKey);
    if (parsed && selectedProcessId && parsed.processId !== selectedProcessId) {
      setSelectedStepKey(null);
      setEditingStepKey(null);
    }
  }, [selectedProcessId, selectedStepKey]);

  const handleSelectStage = useCallback(
    (processId: string) => {
      setSelectedStepKey(null);
      setEditingStepKey(null);
      onSelectProcess(processId);
    },
    [onSelectProcess],
  );

  const handleSelectStep = useCallback(
    (stepKey: string, processId: string) => {
      setSelectedStepKey(stepKey);
      onSelectProcess(processId);
    },
    [onSelectProcess],
  );

  const handleAddStep = useCallback(
    (processId: string) => {
      const proc = systemRef.current.processes.find((p) => p.id === processId);
      const nextIndex = proc ? proc.activities.length : 0;
      onAddActivity(processId, 'New activity step');
      const nextKey = granularStepKey(processId, nextIndex);
      setSelectedStepKey(nextKey);
      setEditingStepKey(nextKey);
      onSelectProcess(processId);
    },
    [onAddActivity, onSelectProcess],
  );

  const handleInsertAfter = useCallback(
    (processId: string, afterIndex: number) => {
      if (afterIndex < 0) {
        onAddActivity(processId, 'New activity step');
        const nextKey = granularStepKey(processId, 0);
        setSelectedStepKey(nextKey);
        setEditingStepKey(nextKey);
        onSelectProcess(processId);
        return;
      }
      onAddActivity(processId, 'New activity step', afterIndex);
      const nextKey = granularStepKey(processId, afterIndex + 1);
      setSelectedStepKey(nextKey);
      setEditingStepKey(nextKey);
      onSelectProcess(processId);
    },
    [onAddActivity, onSelectProcess],
  );

  const handleMoveStep = useCallback(
    (processId: string, stepIndex: number, direction: -1 | 1) => {
      const proc = systemRef.current.processes.find((p) => p.id === processId);
      if (!proc) return;
      const targetIndex = stepIndex + direction;
      if (targetIndex < 0 || targetIndex >= proc.activities.length) return;
      onMoveActivity(processId, stepIndex, direction);
      setEditingStepKey(null);
      setSelectedStepKey(granularStepKey(processId, targetIndex));
      onSelectProcess(processId);
    },
    [onMoveActivity, onSelectProcess],
  );

  const handleDeleteStep = useCallback(
    (processId: string, stepIndex: number) => {
      const proc = systemRef.current.processes.find((p) => p.id === processId);
      const remainingCount = proc ? proc.activities.length - 1 : 0;
      onDeleteActivity(processId, stepIndex);
      setEditingStepKey(null);
      if (remainingCount <= 0) {
        setSelectedStepKey(null);
      } else {
        const fallbackIdx = Math.min(stepIndex, remainingCount - 1);
        setSelectedStepKey(granularStepKey(processId, fallbackIdx));
      }
    },
    [onDeleteActivity],
  );

  const handleTransferStep = useCallback(
    (fromProcessId: string, stepIndex: number, toProcessId: string) => {
      if (fromProcessId === toProcessId) return;
      const targetProc = systemRef.current.processes.find((p) => p.id === toProcessId);
      const nextIndex = targetProc ? targetProc.activities.length : 0;
      onTransferActivityToProcess(fromProcessId, stepIndex, toProcessId);
      setEditingStepKey(null);
      setSelectedStepKey(granularStepKey(toProcessId, nextIndex));
      onSelectProcess(toProcessId);
    },
    [onSelectProcess, onTransferActivityToProcess],
  );

  const callbacks: GranularFlowchartCallbacks = useMemo(
    () => ({
      onAddStep: handleAddStep,
      onEditText: onUpdateActivity,
      onInsertAfter: handleInsertAfter,
      onMoveStep: handleMoveStep,
      onDeleteStep: handleDeleteStep,
      onSelectStep: handleSelectStep,
      onSelectStage: handleSelectStage,
      onOpenTurtle: onOpenFullTurtle,
      onDeleteProcess,
      onDeleteManualLink,
      onRequestDeleteAutoLink,
      onHoverEdge: setHoveredEdgeId,
    }),
    [
      handleAddStep,
      onUpdateActivity,
      handleInsertAfter,
      handleMoveStep,
      handleDeleteStep,
      handleSelectStep,
      handleSelectStage,
      onOpenFullTurtle,
      onDeleteProcess,
      onDeleteManualLink,
      onRequestDeleteAutoLink,
    ],
  );

  const graph = useMemo(
    () =>
      buildGranularFlowchart(
        system,
        orientation,
        validSelectedStepKey,
        selectedProcessId,
        callbacks,
        hoveredEdgeId,
      ),
    [system, orientation, validSelectedStepKey, selectedProcessId, callbacks, hoveredEdgeId],
  );

  // Sync built graph into React Flow state without resetting pan/zoom on step edits
  useEffect(() => {
    setNodes(graph.nodes);
    setEdges(graph.edges);

    if (!hasInitialFitRef.current && graph.nodes.length > 0) {
      hasInitialFitRef.current = true;
      scheduleFit(220, 60);
    }
  }, [graph, setNodes, setEdges, scheduleFit]);

  // Auto-fit when orientation toggles between Horizontal (LR) and Vertical (TB)
  useEffect(() => {
    if (lastOrientationRef.current !== orientation) {
      lastOrientationRef.current = orientation;
      if (graph.nodes.length > 0) {
        scheduleFit(280, 90);
      }
    }
  }, [orientation, graph.nodes.length, scheduleFit]);

  // Handle direct handle-to-handle connector drag between different stages
  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      const sourceProcessId = extractProcessIdFromGranularNodeId(connection.source);
      const targetProcessId = extractProcessIdFromGranularNodeId(connection.target);
      if (!sourceProcessId || !targetProcessId || sourceProcessId === targetProcessId) return;

      onOpenConnectorModal({
        sourceProcessId,
        targetProcessId,
        createNewOutput: true,
        createNewInput: true,
      });
    },
    [onOpenConnectorModal],
  );

  // Forgiving drop: allow dropping a dragged output connector onto ANY node in another stage
  const handleConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent, connectionState: FinalConnectionState) => {
      if (connectionState.isValid || !connectionState.fromNode) return;
      if (connectionState.fromHandle?.type !== 'source') return;

      const sourceProcessId = extractProcessIdFromGranularNodeId(connectionState.fromNode.id);
      if (!sourceProcessId) return;

      const point =
        'changedTouches' in event && event.changedTouches.length > 0
          ? event.changedTouches[0]
          : (event as MouseEvent);
      const targetEl = document.elementFromPoint(point.clientX, point.clientY);
      if (!targetEl) return;

      const nodeWrapper = targetEl.closest('.react-flow__node') as HTMLElement | null;
      const targetNodeId = nodeWrapper?.dataset.id;
      if (!targetNodeId) return;

      const targetProcessId = extractProcessIdFromGranularNodeId(targetNodeId);
      if (!targetProcessId || targetProcessId === sourceProcessId) return;

      onOpenConnectorModal({
        sourceProcessId,
        targetProcessId,
        createNewOutput: true,
        createNewInput: true,
      });
    },
    [onOpenConnectorModal],
  );

  const totalSteps = useMemo(
    () => graph.stageOrder.reduce((sum, proc) => sum + proc.activities.length, 0),
    [graph.stageOrder],
  );

  const editContextValue = useMemo(
    () => ({
      editingStepKey,
      setEditingStepKey,
    }),
    [editingStepKey],
  );

  return (
    <GranularEditContext.Provider value={editContextValue}>
      <div className="tf-canvas-wrap tf-gf-wrap">
        <FlowSvgDefs />

        {/* Top-left floating live-sync status & shape legend */}
        <div className="tf-gf-topbar" role="status" aria-live="polite">
          <span className="tf-gf-sync-badge">
            <span className="tf-gf-sync-dot" aria-hidden="true" />
            <span>Synced with Turtle Diagrams</span>
          </span>
          <span className="tf-gf-stats">
            {graph.stageOrder.length} {graph.stageOrder.length === 1 ? 'stage' : 'stages'} ·{' '}
            {totalSteps} {totalSteps === 1 ? 'step' : 'steps'}
          </span>
          <div className="tf-gf-legend" aria-hidden="true">
            <span className="tf-gf-legend-item">
              <span className="tf-gf-legend-dot tf-gf-dot-start" />
              Start
            </span>
            <span className="tf-gf-legend-item">
              <span className="tf-gf-legend-dot tf-gf-dot-process" />
              Step
            </span>
            <span className="tf-gf-legend-item">
              <span className="tf-gf-legend-dot tf-gf-dot-decision" />
              Gate
            </span>
            <span className="tf-gf-legend-item">
              <span className="tf-gf-legend-dot tf-gf-dot-end" />
              End
            </span>
          </div>
        </div>

        {graph.stageOrder.length === 0 ? (
          <div className="tf-gf-empty-state">
            <div className="tf-card" style={{ maxWidth: 420, textAlign: 'center', alignItems: 'center' }}>
              <div style={{ fontWeight: 700, fontSize: 15 }}>No visible process stages</div>
              <p style={{ fontSize: 12, color: 'var(--muted-foreground, #8b949e)', margin: 0 }}>
                Add a process stage to start building an end-to-end granular flowchart synchronized
                with your Turtle Diagrams.
              </p>
              <button
                type="button"
                className="tf-btn tf-btn-primary"
                onClick={onOpenNewProcessModal}
              >
                <Plus size={14} />
                <span>Add First Stage</span>
              </button>
            </div>
          </div>
        ) : (
          <ReactFlow<GranularFlowchartNode, GranularFlowchartEdge>
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={handleConnect}
            onConnectEnd={handleConnectEnd}
            nodesDraggable={false}
            nodesConnectable
            connectionLineStyle={{ stroke: '#60a5fa', strokeWidth: 2.5, strokeDasharray: '7 5' }}
            onPaneClick={() => {
              setSelectedStepKey(null);
              setEditingStepKey(null);
            }}
            onEdgeMouseEnter={(_, edge) => setHoveredEdgeId(edge.id)}
            onEdgeMouseLeave={() => setHoveredEdgeId(null)}
            minZoom={0.05}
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
                const data = node.data as {
                  isSelected?: boolean;
                  colorAccent?: string;
                  shape?: string;
                };
                if (data.isSelected) return '#22c55e';
                if (node.type === GRANULAR_STEP_NODE_TYPE && data.shape === 'decision') {
                  return '#f59e0b';
                }
                return data.colorAccent || '#38bdf8';
              }}
            />
          </ReactFlow>
        )}

        {/* Compact floating Selected-Step Inspector Strip (bottom-left) */}
        {selectedStepInfo && (
          <div className="tf-gf-inspector" role="region" aria-label="Selected step editor">
            <div className="tf-gf-inspector-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                <span className="tf-gf-step-num">
                  {selectedStepInfo.process.code}.{selectedStepInfo.stepIndex + 1}
                </span>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  title={selectedStepInfo.process.name}
                >
                  {selectedStepInfo.process.name}
                </span>
              </div>
              <button
                type="button"
                className="tf-icon-btn"
                title="Close step inspector"
                aria-label="Close step inspector"
                onClick={() => {
                  setSelectedStepKey(null);
                  setEditingStepKey(null);
                }}
              >
                <X size={14} />
              </button>
            </div>

            <div className="tf-gf-inspector-row">
              <label htmlFor="tf-gf-step-text-input" className="tf-gf-inspector-label">
                Step
              </label>
              <input
                id="tf-gf-step-text-input"
                type="text"
                className="tf-input tf-gf-inspector-input"
                value={selectedStepInfo.text}
                placeholder="Describe activity step..."
                onChange={(e) =>
                  onUpdateActivity(
                    selectedStepInfo.process.id,
                    selectedStepInfo.stepIndex,
                    e.target.value,
                  )
                }
              />
            </div>

            <div className="tf-gf-inspector-row">
              <label htmlFor="tf-gf-stage-select" className="tf-gf-inspector-label">
                Stage
              </label>
              <select
                id="tf-gf-stage-select"
                aria-label="Move step to stage"
                className="tf-input tf-gf-inspector-select"
                value={selectedStepInfo.process.id}
                onChange={(e) =>
                  handleTransferStep(
                    selectedStepInfo.process.id,
                    selectedStepInfo.stepIndex,
                    e.target.value,
                  )
                }
              >
                {graph.stageOrder.map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.code} — {stage.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="tf-gf-inspector-actions">
              <button
                type="button"
                className="tf-btn"
                style={{ padding: '4px 7px' }}
                disabled={selectedStepInfo.stepIndex === 0}
                title="Move step earlier"
                aria-label="Move selected step earlier"
                onClick={() =>
                  handleMoveStep(selectedStepInfo.process.id, selectedStepInfo.stepIndex, -1)
                }
              >
                {orientation === 'LR' ? <ArrowUp size={12} /> : <ArrowLeft size={12} />}
              </button>

              <button
                type="button"
                className="tf-btn"
                style={{ padding: '4px 7px' }}
                disabled={
                  selectedStepInfo.stepIndex >= selectedStepInfo.process.activities.length - 1
                }
                title="Move step later"
                aria-label="Move selected step later"
                onClick={() =>
                  handleMoveStep(selectedStepInfo.process.id, selectedStepInfo.stepIndex, 1)
                }
              >
                {orientation === 'LR' ? <ArrowDown size={12} /> : <ArrowRight size={12} />}
              </button>

              <button
                type="button"
                className="tf-btn"
                style={{ padding: '4px 8px' }}
                title="Insert a new step directly after this step"
                onClick={() =>
                  handleInsertAfter(selectedStepInfo.process.id, selectedStepInfo.stepIndex)
                }
              >
                <Plus size={12} />
                <span>Insert After</span>
              </button>

              <button
                type="button"
                className="tf-btn tf-btn-danger"
                style={{ padding: '4px 8px' }}
                title="Delete this step"
                onClick={() =>
                  handleDeleteStep(selectedStepInfo.process.id, selectedStepInfo.stepIndex)
                }
              >
                <Trash2 size={12} />
                <span>Delete</span>
              </button>

              <button
                type="button"
                className="tf-btn tf-gf-inspector-turtle-btn"
                style={{ padding: '4px 9px', marginLeft: 'auto' }}
                title={`Open ${selectedStepInfo.process.code} in Turtle Diagram view`}
                onClick={() => onOpenFullTurtle(selectedStepInfo.process.id)}
              >
                <Maximize2 size={12} />
                <span>Open in Turtle View</span>
              </button>
            </div>
          </div>
        )}

        {/* Bottom-center interactive flowchart toolbar */}
        <div className="tf-toolbar tf-gf-toolbar" role="toolbar" aria-label="Granular flowchart controls">
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <button
              type="button"
              className="tf-icon-btn"
              title="Zoom out"
              aria-label="Zoom out"
              onClick={() => zoomOut({ duration: 180 })}
            >
              <Minus size={14} />
            </button>
            <span
              style={{
                fontFamily: 'ui-monospace, monospace',
                fontSize: 12,
                minWidth: 44,
                textAlign: 'center',
                color: 'var(--muted-foreground, #8b949e)',
              }}
            >
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              className="tf-icon-btn"
              title="Zoom in"
              aria-label="Zoom in"
              onClick={() => zoomIn({ duration: 180 })}
            >
              <Plus size={14} />
            </button>
          </div>

          <div className="tf-toolbar-sep" />

          <button
            type="button"
            className="tf-btn"
            style={{ padding: '4px 8px' }}
            title="Fit entire flowchart in view"
            onClick={() => fitView({ padding: 0.16, minZoom: 0.05, duration: 240 })}
          >
            <Maximize size={13} />
            <span>Fit</span>
          </button>

          <div className="tf-toolbar-sep" />

          <div className="tf-mini-seg tf-gf-orient-toggle" role="group" aria-label="Flowchart orientation">
            <button
              type="button"
              className={orientation === 'LR' ? 'active' : ''}
              aria-pressed={orientation === 'LR'}
              title="Horizontal swimlanes: stages flow Left → Right, steps flow Top → Bottom"
              onClick={() => setOrientation('LR')}
            >
              <ArrowRightLeft size={12} />
              <span>Horizontal</span>
            </button>
            <button
              type="button"
              className={orientation === 'TB' ? 'active' : ''}
              aria-pressed={orientation === 'TB'}
              title="Vertical swimlanes: stages flow Top → Bottom, steps flow Left → Right"
              onClick={() => setOrientation('TB')}
            >
              <ArrowUpDown size={12} />
              <span>Vertical</span>
            </button>
          </div>

          <div className="tf-toolbar-sep" />

          <button
            type="button"
            className="tf-btn"
            style={{ padding: '4px 8px' }}
            title="Create a new process stage"
            onClick={onOpenNewProcessModal}
          >
            <Plus size={13} />
            <span>Add Stage</span>
          </button>

          <button
            type="button"
            className="tf-btn"
            style={{ padding: '4px 8px' }}
            title="Connect two stages with an Input/Output handoff"
            onClick={() =>
              onOpenConnectorModal({
                sourceProcessId:
                  selectedStepInfo?.process.id ?? selectedProcessId ?? graph.stageOrder[0]?.id,
                createNewOutput: true,
                createNewInput: true,
              })
            }
          >
            <Cable size={13} />
            <span>Connect Stages</span>
          </button>
        </div>
      </div>
    </GranularEditContext.Provider>
  );
}

export function GranularFlowchartView(props: GranularFlowchartViewProps) {
  return (
    <ReactFlowProvider>
      <GranularFlowchartInner {...props} />
    </ReactFlowProvider>
  );
}
