import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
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
  type OnNodeDrag,
} from '@xyflow/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  ArrowUpDown,
  Cable,
  GitFork,
  LayoutGrid,
  Maximize,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildGranularFlowchart,
  extractProcessIdFromGranularNodeId,
  extractStepTargetFromGranularNodeId,
  getStageHeaderHeight,
  GRANULAR_BRANCH_META,
  GRANULAR_STAGE_NODE_TYPE,
  GRANULAR_STEP_NODE_TYPE,
  granularStageNodeId,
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
  GranularBranchType,
  GranularLayoutState,
  GranularStageBoxLayout,
  GranularStepFlowLink,
  GranularStepShape,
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
  onUpdateGranularLayout: (
    updater: (prev: GranularLayoutState) => GranularLayoutState,
    options?: { coalesceKey?: string; notice?: string },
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

const SHAPE_OPTIONS: { value: GranularStepShape | 'auto'; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'start', label: 'Start' },
  { value: 'process', label: 'Step' },
  { value: 'decision', label: 'Decision' },
  { value: 'end', label: 'End' },
];

function createStepLinkId(): string {
  return `gfl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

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
  onUpdateGranularLayout,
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

  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;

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
        fitView({ padding: 0.14, minZoom: 0.05, duration });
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
    const shapeOverride = system.granularLayout?.stepShapes?.[selectedStepKey!];
    const outgoingLinks = (system.granularLayout?.customStepLinks ?? []).filter(
      (link) =>
        link.sourceProcessId === parsed.processId && link.sourceStepIndex === parsed.stepIndex,
    );
    const hasSuppressedAutoEdges = (system.granularLayout?.suppressedStepEdges ?? []).some((key) =>
      key.startsWith(`${parsed.processId}::`),
    );
    return {
      stepKey: selectedStepKey!,
      process,
      stepIndex: parsed.stepIndex,
      text: process.activities[parsed.stepIndex],
      shapeOverride,
      outgoingLinks,
      hasSuppressedAutoEdges,
    };
  }, [selectedStepKey, system.processes, system.granularLayout]);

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

  const handleResizeStage = useCallback(
    (processId: string, box: GranularStageBoxLayout) => {
      onUpdateGranularLayout((prev) => ({
        ...prev,
        stagePositions: {
          ...(prev.stagePositions ?? {}),
          [processId]: {
            x: Math.round(box.x),
            y: Math.round(box.y),
            width: box.width ? Math.round(box.width) : undefined,
            height: box.height ? Math.round(box.height) : undefined,
          },
        },
      }));
    },
    [onUpdateGranularLayout],
  );

  const handleTidyStage = useCallback(
    (processId: string) => {
      onUpdateGranularLayout(
        (prev) => {
          const nextSteps = { ...(prev.stepPositions ?? {}) };
          for (const key of Object.keys(nextSteps)) {
            if (key.startsWith(`${processId}::`)) {
              delete nextSteps[key];
            }
          }
          const nextStages = { ...(prev.stagePositions ?? {}) };
          if (nextStages[processId]) {
            nextStages[processId] = {
              x: nextStages[processId].x,
              y: nextStages[processId].y,
            };
          }
          return {
            ...prev,
            stagePositions: nextStages,
            stepPositions: nextSteps,
          };
        },
        { notice: 'Tidied steps inside process block' },
      );
    },
    [onUpdateGranularLayout],
  );

  const handleChangeStepShape = useCallback(
    (processId: string, stepIndex: number, shape?: GranularStepShape) => {
      const key = granularStepKey(processId, stepIndex);
      onUpdateGranularLayout((prev) => {
        const nextShapes = { ...(prev.stepShapes ?? {}) };
        if (!shape) {
          delete nextShapes[key];
        } else {
          nextShapes[key] = shape;
        }
        return {
          ...prev,
          stepShapes: nextShapes,
        };
      });
    },
    [onUpdateGranularLayout],
  );

  const handleCreateStepFlowLink = useCallback(
    (
      sourceProcessId: string,
      sourceStepIndex: number,
      targetProcessId: string,
      targetStepIndex: number,
      sourceHandle?: string,
      targetHandle?: string,
      forcedBranch?: { branchType: GranularBranchType; label: string },
    ) => {
      if (sourceProcessId === targetProcessId && sourceStepIndex === targetStepIndex) return;

      const sourceNode = nodesRef.current.find(
        (n) =>
          n.type === GRANULAR_STEP_NODE_TYPE &&
          n.data.processId === sourceProcessId &&
          n.data.stepIndex === sourceStepIndex,
      );
      const isSourceDecision =
        sourceNode?.type === GRANULAR_STEP_NODE_TYPE && sourceNode.data.shape === 'decision';

      onUpdateGranularLayout(
        (prev) => {
          const existingLinks = prev.customStepLinks ?? [];
          const duplicate = existingLinks.find(
            (l) =>
              l.sourceProcessId === sourceProcessId &&
              l.sourceStepIndex === sourceStepIndex &&
              l.targetProcessId === targetProcessId &&
              l.targetStepIndex === targetStepIndex,
          );
          if (duplicate) {
            return {
              ...prev,
              customStepLinks: existingLinks.map((l) =>
                l.id === duplicate.id
                  ? {
                      ...l,
                      sourceHandle: sourceHandle ?? l.sourceHandle,
                      targetHandle: targetHandle ?? l.targetHandle,
                    }
                  : l,
              ),
            };
          }

          let branchType: GranularBranchType = forcedBranch?.branchType ?? 'default';
          let label = forcedBranch?.label ?? '';

          if (!forcedBranch) {
            if (isSourceDecision) {
              const fromSame = existingLinks.filter(
                (l) =>
                  l.sourceProcessId === sourceProcessId && l.sourceStepIndex === sourceStepIndex,
              );
              if (!fromSame.some((l) => l.branchType === 'yes')) {
                branchType = 'yes';
                label = 'Yes';
              } else if (!fromSame.some((l) => l.branchType === 'no')) {
                branchType = 'no';
                label = 'No';
              } else {
                branchType = 'rework';
                label = 'Rework';
              }
            } else if (sourceProcessId === targetProcessId && targetStepIndex < sourceStepIndex) {
              branchType = 'rework';
              label = 'Loop';
            }
          }

          const created: GranularStepFlowLink = {
            id: createStepLinkId(),
            sourceProcessId,
            sourceStepIndex,
            targetProcessId,
            targetStepIndex,
            branchType,
            label,
            sourceHandle,
            targetHandle,
          };

          return {
            ...prev,
            customStepLinks: [...existingLinks, created],
          };
        },
        {
          notice: isSourceDecision
            ? 'Added decision branch — click pill to switch Yes / No / Rework'
            : 'Added step flow arrow',
        },
      );
    },
    [onUpdateGranularLayout],
  );

  const handleDeleteStepFlowLink = useCallback(
    (linkId: string) => {
      onUpdateGranularLayout(
        (prev) => ({
          ...prev,
          customStepLinks: (prev.customStepLinks ?? []).filter((l) => l.id !== linkId),
        }),
        { notice: 'Removed step flow arrow' },
      );
    },
    [onUpdateGranularLayout],
  );

  const handleCycleStepFlowBranch = useCallback(
    (linkId: string) => {
      onUpdateGranularLayout((prev) => ({
        ...prev,
        customStepLinks: (prev.customStepLinks ?? []).map((link) => {
          if (link.id !== linkId) return link;
          const current: GranularBranchType = link.branchType ?? 'default';
          const nextType = GRANULAR_BRANCH_META[current].next;
          const nextDefaultLabel =
            nextType === 'default' ? '' : GRANULAR_BRANCH_META[nextType].label;
          return {
            ...link,
            branchType: nextType,
            label: nextDefaultLabel,
          };
        }),
      }));
    },
    [onUpdateGranularLayout],
  );

  const handleUpdateStepFlowLabel = useCallback(
    (linkId: string, label: string) => {
      onUpdateGranularLayout(
        (prev) => ({
          ...prev,
          customStepLinks: (prev.customStepLinks ?? []).map((link) =>
            link.id === linkId ? { ...link, label } : link,
          ),
        }),
        { coalesceKey: `gf-branch-label:${linkId}` },
      );
    },
    [onUpdateGranularLayout],
  );

  const handleSuppressAutoStepEdge = useCallback(
    (edgeKey: string) => {
      onUpdateGranularLayout(
        (prev) => {
          const existing = prev.suppressedStepEdges ?? [];
          if (existing.includes(edgeKey)) return prev;
          return {
            ...prev,
            suppressedStepEdges: [...existing, edgeKey],
          };
        },
        { notice: 'Removed sequential arrow (drag handles to draw custom flow)' },
      );
    },
    [onUpdateGranularLayout],
  );

  const handleRestoreStageAutoEdges = useCallback(
    (processId: string) => {
      onUpdateGranularLayout(
        (prev) => ({
          ...prev,
          suppressedStepEdges: (prev.suppressedStepEdges ?? []).filter(
            (key) => !key.startsWith(`${processId}::`),
          ),
        }),
        { notice: 'Restored sequential arrows for this process' },
      );
    },
    [onUpdateGranularLayout],
  );

  const handleAutoOrganize = useCallback(() => {
    onUpdateGranularLayout(
      (prev) => ({
        ...prev,
        stagePositions: undefined,
        stepPositions: undefined,
      }),
      { notice: 'Auto-organized all process blocks and steps' },
    );
    scheduleFit(280, 90);
  }, [onUpdateGranularLayout, scheduleFit]);

  const handleSwitchOrientation = useCallback(
    (nextOrientation: FlowchartOrientation) => {
      if (nextOrientation === orientation) return;
      setOrientation(nextOrientation);
      // Clear manual positions so the new orientation snaps cleanly (undoable with Ctrl/Cmd+Z)
      const layout = systemRef.current.granularLayout;
      if (
        (layout?.stagePositions && Object.keys(layout.stagePositions).length > 0) ||
        (layout?.stepPositions && Object.keys(layout.stepPositions).length > 0)
      ) {
        onUpdateGranularLayout((prev) => ({
          ...prev,
          stagePositions: undefined,
          stepPositions: undefined,
        }));
      }
    },
    [orientation, onUpdateGranularLayout],
  );

  // Persist dragged Stage Container Blocks and freely repositioned Child Steps inside their blocks
  const handleNodeDragStop: OnNodeDrag<GranularFlowchartNode> = useCallback(
    (_event, draggedNode) => {
      if (draggedNode.type === GRANULAR_STAGE_NODE_TYPE) {
        const processId = draggedNode.data.processId;
        onUpdateGranularLayout((prev) => {
          const prevBox = prev.stagePositions?.[processId];
          return {
            ...prev,
            stagePositions: {
              ...(prev.stagePositions ?? {}),
              [processId]: {
                ...prevBox,
                x: Math.round(draggedNode.position.x),
                y: Math.round(draggedNode.position.y),
              },
            },
          };
        });
        return;
      }

      if (draggedNode.type === GRANULAR_STEP_NODE_TYPE) {
        if (draggedNode.data.isEmptyPlaceholder) return;
        const { processId, stepIndex } = draggedNode.data;
        if (stepIndex < 0) return;

        const headerHeight = getStageHeaderHeight(orientation);
        const minX = 16;
        const minY = headerHeight + 16;

        const rawX = Math.round(draggedNode.position.x);
        const rawY = Math.round(draggedNode.position.y);
        const shiftX = rawX < minX ? minX - rawX : 0;
        const shiftY = rawY < minY ? minY - rawY : 0;

        // Snapshot all sibling step positions in this stage so they remain anchored as you arrange
        const stageNodeId = granularStageNodeId(processId);
        const currentStageNode = nodesRef.current.find((n) => n.id === stageNodeId);
        const siblingStepNodes = nodesRef.current.filter(
          (n): n is Extract<GranularFlowchartNode, { type: typeof GRANULAR_STEP_NODE_TYPE }> =>
            n.type === GRANULAR_STEP_NODE_TYPE &&
            n.data.processId === processId &&
            !n.data.isEmptyPlaceholder &&
            n.data.stepIndex >= 0,
        );

        onUpdateGranularLayout((prev) => {
          const nextStepPositions = { ...(prev.stepPositions ?? {}) };

          for (const sibling of siblingStepNodes) {
            const sibKey = granularStepKey(processId, sibling.data.stepIndex);
            if (sibling.data.stepIndex === stepIndex) {
              nextStepPositions[sibKey] = {
                x: Math.max(minX, rawX),
                y: Math.max(minY, rawY),
              };
            } else {
              nextStepPositions[sibKey] = {
                x: Math.max(minX, Math.round(sibling.position.x) + shiftX),
                y: Math.max(minY, Math.round(sibling.position.y) + shiftY),
              };
            }
          }

          let nextStagePositions = prev.stagePositions;
          if ((shiftX > 0 || shiftY > 0) && currentStageNode) {
            const prevBox = prev.stagePositions?.[processId];
            nextStagePositions = {
              ...(prev.stagePositions ?? {}),
              [processId]: {
                ...prevBox,
                x: Math.round(currentStageNode.position.x) - shiftX,
                y: Math.round(currentStageNode.position.y) - shiftY,
              },
            };
          }

          return {
            ...prev,
            stagePositions: nextStagePositions,
            stepPositions: nextStepPositions,
          };
        });
      }
    },
    [orientation, onUpdateGranularLayout],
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
      onResizeStage: handleResizeStage,
      onTidyStage: handleTidyStage,
      onChangeShape: handleChangeStepShape,
      onDeleteManualLink,
      onRequestDeleteAutoLink,
      onDeleteStepFlowLink: handleDeleteStepFlowLink,
      onCycleStepFlowBranch: handleCycleStepFlowBranch,
      onSuppressAutoStepEdge: handleSuppressAutoStepEdge,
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
      handleResizeStage,
      handleTidyStage,
      handleChangeStepShape,
      onDeleteManualLink,
      onRequestDeleteAutoLink,
      handleDeleteStepFlowLink,
      handleCycleStepFlowBranch,
      handleSuppressAutoStepEdge,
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

  // Sync built graph into React Flow state without resetting pan/zoom on edits or drags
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

  // Handle connector drag:
  // - Between two steps in the SAME process block -> creates an intra-stage flow/decision arrow!
  // - Between two DIFFERENT process blocks -> opens Connector Modal (synced with Turtle I/O!)
  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      const srcStep = extractStepTargetFromGranularNodeId(connection.source);
      const dstStep = extractStepTargetFromGranularNodeId(connection.target);

      if (srcStep && dstStep && srcStep.processId === dstStep.processId) {
        handleCreateStepFlowLink(
          srcStep.processId,
          srcStep.stepIndex,
          dstStep.processId,
          dstStep.stepIndex,
          connection.sourceHandle ?? undefined,
          connection.targetHandle ?? undefined,
        );
        return;
      }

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
    [handleCreateStepFlowLink, onOpenConnectorModal],
  );

  // Forgiving drop: dropping a connector wire onto a step card in the same stage creates a flow arrow;
  // dropping onto another stage opens the Connector Modal.
  const handleConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent, connectionState: FinalConnectionState) => {
      if (connectionState.isValid || !connectionState.fromNode) return;

      const point =
        'changedTouches' in event && event.changedTouches.length > 0
          ? event.changedTouches[0]
          : (event as MouseEvent);
      const targetEl = document.elementFromPoint(point.clientX, point.clientY);
      if (!targetEl) return;

      const nodeWrapper = targetEl.closest('.react-flow__node') as HTMLElement | null;
      const targetNodeId = nodeWrapper?.dataset.id;
      if (!targetNodeId || targetNodeId === connectionState.fromNode.id) return;

      const srcStep = extractStepTargetFromGranularNodeId(connectionState.fromNode.id);
      const dstStep = extractStepTargetFromGranularNodeId(targetNodeId);

      if (srcStep && dstStep && srcStep.processId === dstStep.processId) {
        handleCreateStepFlowLink(
          srcStep.processId,
          srcStep.stepIndex,
          dstStep.processId,
          dstStep.stepIndex,
          connectionState.fromHandle?.id ?? undefined,
        );
        return;
      }

      const sourceProcessId = extractProcessIdFromGranularNodeId(connectionState.fromNode.id);
      const targetProcessId = extractProcessIdFromGranularNodeId(targetNodeId);
      if (!sourceProcessId || !targetProcessId || targetProcessId === sourceProcessId) return;

      onOpenConnectorModal({
        sourceProcessId,
        targetProcessId,
        createNewOutput: true,
        createNewInput: true,
      });
    },
    [handleCreateStepFlowLink, onOpenConnectorModal],
  );

  const totalSteps = useMemo(
    () => graph.stageOrder.reduce((sum, proc) => sum + proc.activities.length, 0),
    [graph.stageOrder],
  );

  const hasCustomLayout = Boolean(
    (system.granularLayout?.stagePositions &&
      Object.keys(system.granularLayout.stagePositions).length > 0) ||
      (system.granularLayout?.stepPositions &&
        Object.keys(system.granularLayout.stepPositions).length > 0),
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

        {/* Top-left floating live-sync status, tips & shape legend */}
        <div className="tf-gf-topbar" role="status" aria-live="polite">
          <span className="tf-gf-sync-badge">
            <span className="tf-gf-sync-dot" aria-hidden="true" />
            <span>Synced with Turtle Diagrams</span>
          </span>
          <span className="tf-gf-stats">
            {graph.stageOrder.length} {graph.stageOrder.length === 1 ? 'process' : 'processes'} ·{' '}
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
              Decision
            </span>
            <span className="tf-gf-legend-item">
              <span className="tf-gf-legend-dot tf-gf-dot-end" />
              End
            </span>
          </div>
          <span className="tf-gf-hint-pill">
            Drag blocks &amp; steps · Connect handles for Yes/No branches
          </span>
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
            onNodeDragStop={handleNodeDragStop}
            onConnect={handleConnect}
            onConnectEnd={handleConnectEnd}
            connectionMode={ConnectionMode.Loose}
            nodesDraggable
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
                if (node.type === GRANULAR_STAGE_NODE_TYPE) {
                  return 'rgba(56, 189, 248, 0.16)';
                }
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

        {/* Floating Selected-Step Inspector Strip (bottom-left above toolbar) */}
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
              <span className="tf-gf-inspector-label">Type</span>
              <div className="tf-gf-shape-picker" role="group" aria-label="Step flowchart shape">
                {SHAPE_OPTIONS.map((opt) => {
                  const isActive =
                    opt.value === 'auto'
                      ? !selectedStepInfo.shapeOverride
                      : selectedStepInfo.shapeOverride === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`tf-gf-shape-pill ${isActive ? 'active' : ''} ${opt.value === 'decision' ? 'tf-gf-shape-pill-decision' : ''}`}
                      onClick={() =>
                        handleChangeStepShape(
                          selectedStepInfo.process.id,
                          selectedStepInfo.stepIndex,
                          opt.value === 'auto' ? undefined : opt.value,
                        )
                      }
                    >
                      {opt.value === 'decision' && <GitFork size={10} />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="tf-gf-inspector-row">
              <label htmlFor="tf-gf-stage-select" className="tf-gf-inspector-label">
                Block
              </label>
              <select
                id="tf-gf-stage-select"
                aria-label="Move step to process block"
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

            {/* Flow & Decision Branches section */}
            <div className="tf-gf-branches-box">
              <div className="tf-gf-branches-head">
                <span className="tf-gf-branches-title">
                  <GitFork size={11} />
                  <span>Flow &amp; Decision Branches</span>
                </span>
                <select
                  aria-label="Add branch arrow to another step"
                  className="tf-input tf-gf-branch-add-select"
                  value=""
                  onChange={(e) => {
                    const parsed = parseGranularStepKey(e.target.value);
                    if (!parsed) return;
                    handleCreateStepFlowLink(
                      selectedStepInfo.process.id,
                      selectedStepInfo.stepIndex,
                      parsed.processId,
                      parsed.stepIndex,
                    );
                  }}
                >
                  <option value="">+ Add branch to step…</option>
                  {selectedStepInfo.process.activities.length > 1 && (
                    <optgroup label={`Inside ${selectedStepInfo.process.code}`}>
                      {selectedStepInfo.process.activities.map((act, idx) =>
                        idx === selectedStepInfo.stepIndex ? null : (
                          <option
                            key={`${selectedStepInfo.process.id}::${idx}`}
                            value={granularStepKey(selectedStepInfo.process.id, idx)}
                          >
                            {selectedStepInfo.process.code}.{idx + 1} —{' '}
                            {act.length > 34 ? `${act.slice(0, 32)}…` : act}
                          </option>
                        ),
                      )}
                    </optgroup>
                  )}
                  {graph.stageOrder
                    .filter((s) => s.id !== selectedStepInfo.process.id && s.activities.length > 0)
                    .map((stage) => (
                      <optgroup key={stage.id} label={`${stage.code} — ${stage.name}`}>
                        {stage.activities.map((act, idx) => (
                          <option
                            key={`${stage.id}::${idx}`}
                            value={granularStepKey(stage.id, idx)}
                          >
                            {stage.code}.{idx + 1} — {act.length > 34 ? `${act.slice(0, 32)}…` : act}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                </select>
              </div>

              {selectedStepInfo.outgoingLinks.length > 0 && (
                <div className="tf-gf-branch-list">
                  {selectedStepInfo.outgoingLinks.map((link) => {
                    const dstProc = system.processes.find((p) => p.id === link.targetProcessId);
                    const bType: GranularBranchType = link.branchType ?? 'default';
                    const bMeta = GRANULAR_BRANCH_META[bType];
                    return (
                      <div key={link.id} className="tf-gf-branch-item">
                        <button
                          type="button"
                          className="tf-gf-branch-type-chip"
                          style={{
                            borderColor: bMeta.color,
                            color: bMeta.color,
                          }}
                          title="Click to cycle Yes / No / Rework / Flow"
                          onClick={() => handleCycleStepFlowBranch(link.id)}
                        >
                          {bMeta.label}
                        </button>
                        <input
                          type="text"
                          className="tf-input tf-gf-branch-label-input"
                          placeholder="Branch label…"
                          value={link.label ?? ''}
                          onChange={(e) => handleUpdateStepFlowLabel(link.id, e.target.value)}
                        />
                        <span className="tf-gf-branch-target">
                          → {dstProc?.code ?? '?'}.{link.targetStepIndex + 1}
                        </span>
                        <button
                          type="button"
                          className="tf-gf-step-action-btn tf-gf-step-action-danger"
                          title="Delete branch"
                          aria-label="Delete branch"
                          onClick={() => handleDeleteStepFlowLink(link.id)}
                        >
                          <X size={11} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedStepInfo.hasSuppressedAutoEdges && (
                <button
                  type="button"
                  className="tf-gf-restore-edges-btn"
                  onClick={() => handleRestoreStageAutoEdges(selectedStepInfo.process.id)}
                >
                  <RotateCcw size={10} />
                  <span>Restore removed auto-arrows in {selectedStepInfo.process.code}</span>
                </button>
              )}
            </div>

            <div className="tf-gf-inspector-actions">
              <button
                type="button"
                className="tf-btn"
                style={{ padding: '4px 7px' }}
                disabled={selectedStepInfo.stepIndex === 0}
                title="Move step earlier in sequence"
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
                title="Move step later in sequence"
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
                <span>Turtle View</span>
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
            onClick={() => fitView({ padding: 0.14, minZoom: 0.05, duration: 240 })}
          >
            <Maximize size={13} />
            <span>Fit</span>
          </button>

          <button
            type="button"
            className={`tf-btn ${hasCustomLayout ? 'tf-gf-organize-btn-active' : ''}`}
            style={{ padding: '4px 8px' }}
            title="Auto-organize all process blocks and steps into a clean grid (keeps custom decision branches)"
            onClick={handleAutoOrganize}
          >
            <LayoutGrid size={13} />
            <span>Auto-Organize</span>
          </button>

          <div className="tf-toolbar-sep" />

          <div className="tf-mini-seg tf-gf-orient-toggle" role="group" aria-label="Flowchart orientation">
            <button
              type="button"
              className={orientation === 'LR' ? 'active' : ''}
              aria-pressed={orientation === 'LR'}
              title="Horizontal swimlanes: process blocks flow Left → Right, steps flow Top → Bottom"
              onClick={() => handleSwitchOrientation('LR')}
            >
              <ArrowRightLeft size={12} />
              <span>Horizontal</span>
            </button>
            <button
              type="button"
              className={orientation === 'TB' ? 'active' : ''}
              aria-pressed={orientation === 'TB'}
              title="Vertical swimlanes: process blocks flow Top → Bottom, steps flow Left → Right"
              onClick={() => handleSwitchOrientation('TB')}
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
            title="Create a new process block"
            onClick={onOpenNewProcessModal}
          >
            <Plus size={13} />
            <span>Add Stage</span>
          </button>

          <button
            type="button"
            className="tf-btn"
            style={{ padding: '4px 8px' }}
            title="Connect two process blocks with an Input/Output handoff"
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
