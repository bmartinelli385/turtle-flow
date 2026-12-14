import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import {
  Handle,
  NodeResizer,
  Position,
  useUpdateNodeInternals,
  type NodeProps,
} from '@xyflow/react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GitFork,
  GripVertical,
  LayoutGrid,
  Maximize2,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  GRANULAR_HANDOFF_IN_HANDLE,
  GRANULAR_HANDOFF_OUT_HANDLE,
  GRANULAR_STEP_IN_HANDLE,
  GRANULAR_STEP_OUT_HANDLE,
  type GranularStageNode as GranularStageFlowNode,
  type GranularStepNode as GranularStepFlowNode,
} from '../lib/granularFlowchart';

export interface GranularEditContextValue {
  editingStepKey: string | null;
  setEditingStepKey: (stepKey: string | null) => void;
}

export const GranularEditContext = createContext<GranularEditContextValue>({
  editingStepKey: null,
  setEditingStepKey: () => {},
});

export function GranularStageNode({ data, selected }: NodeProps<GranularStageFlowNode>) {
  const {
    processId,
    code,
    name,
    systemType,
    stepCount,
    isSelected,
    colorAccent,
    orientation,
    headerHeight,
    minBoxWidth,
    minBoxHeight,
    hasCustomStepPositions,
    onAddStep,
    onOpenTurtle,
    onDeleteProcess,
    onSelectStage,
    onResizeStage,
    onTidyStage,
  } = data;

  const isCompactHeader = orientation === 'LR';
  const boxStyle: CSSProperties & { '--gf-accent': string } = {
    '--gf-accent': colorAccent,
  };

  return (
    <div
      className={`tf-gf-stage-box ${isSelected ? 'tf-gf-stage-box-selected' : ''}`}
      style={boxStyle}
      data-process-id={processId}
      onClick={() => onSelectStage(processId)}
    >
      <NodeResizer
        isVisible={Boolean(selected || isSelected)}
        minWidth={minBoxWidth}
        minHeight={minBoxHeight}
        lineClassName="tf-gf-resizer-line"
        handleClassName="tf-gf-resizer-handle"
        onResizeEnd={(_event, params) => {
          onResizeStage?.(processId, {
            x: Math.round(params.x),
            y: Math.round(params.y),
            width: Math.round(params.width),
            height: Math.round(params.height),
          });
        }}
      />

      {/* Encompassing Process Container Header (draggable to move entire process + its steps) */}
      <div
        className={`tf-gf-stage-header ${isCompactHeader ? 'tf-gf-stage-header-compact' : ''}`}
        style={{ height: headerHeight }}
        title="Drag process block to organize · Steps inside move independently"
      >
        {isCompactHeader ? (
          <>
            <div className="tf-gf-stage-header-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                <GripVertical size={13} className="tf-gf-drag-grip" aria-hidden="true" />
                <span className="tf-gf-stage-code">{code}</span>
                {systemType && (
                  <span
                    className="tf-gf-stage-domain"
                    style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 88 }}
                    title={systemType}
                  >
                    {systemType}
                  </span>
                )}
              </div>

              <div className="tf-gf-stage-right" style={{ gap: 3 }}>
                <button
                  type="button"
                  className="tf-btn tf-gf-stage-add-btn nodrag nopan"
                  title={`Add a new activity step to ${code}`}
                  aria-label={`Add step to ${code}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddStep(processId);
                  }}
                >
                  <Plus size={12} />
                  <span>Step</span>
                </button>

                {hasCustomStepPositions && onTidyStage && (
                  <button
                    type="button"
                    className="tf-icon-btn tf-gf-stage-turtle-btn nodrag nopan"
                    title={`Auto-tidy steps inside ${code}`}
                    aria-label={`Auto-tidy steps inside ${code}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onTidyStage(processId);
                    }}
                  >
                    <LayoutGrid size={12} />
                  </button>
                )}

                <button
                  type="button"
                  className="tf-icon-btn tf-gf-stage-turtle-btn nodrag nopan"
                  title={`Open ${code} in Turtle Diagram view`}
                  aria-label={`Open ${code} in Turtle View`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenTurtle(processId);
                  }}
                >
                  <Maximize2 size={12} />
                </button>

                {onDeleteProcess && (
                  <button
                    type="button"
                    className="tf-icon-btn tf-icon-btn-danger nodrag nopan"
                    title={`Delete process ${code}`}
                    aria-label={`Delete process ${code}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteProcess(processId);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>

            <div className="tf-gf-stage-header-row">
              <span className="tf-gf-stage-name" title={name}>
                {name}
              </span>
              <span className="tf-gf-stage-count">
                {stepCount} {stepCount === 1 ? 'step' : 'steps'}
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="tf-gf-stage-left">
              <GripVertical size={14} className="tf-gf-drag-grip" aria-hidden="true" />
              <span className="tf-gf-stage-code">{code}</span>
              <span className="tf-gf-stage-name" title={name}>
                {name}
              </span>
              {systemType && <span className="tf-gf-stage-domain">{systemType}</span>}
            </div>

            <div className="tf-gf-stage-right">
              <span className="tf-gf-stage-count">
                {stepCount} {stepCount === 1 ? 'step' : 'steps'}
              </span>

              <button
                type="button"
                className="tf-btn tf-gf-stage-add-btn nodrag nopan"
                title={`Add a new activity step to ${code}`}
                aria-label={`Add step to ${code}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onAddStep(processId);
                }}
              >
                <Plus size={12} />
                <span>Step</span>
              </button>

              {hasCustomStepPositions && onTidyStage && (
                <button
                  type="button"
                  className="tf-icon-btn tf-gf-stage-turtle-btn nodrag nopan"
                  title={`Auto-tidy steps inside ${code}`}
                  aria-label={`Auto-tidy steps inside ${code}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onTidyStage(processId);
                  }}
                >
                  <LayoutGrid size={13} />
                </button>
              )}

              <button
                type="button"
                className="tf-icon-btn tf-gf-stage-turtle-btn nodrag nopan"
                title={`Open ${code} in Turtle Diagram view`}
                aria-label={`Open ${code} in Turtle View`}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenTurtle(processId);
                }}
              >
                <Maximize2 size={13} />
              </button>

              {onDeleteProcess && (
                <button
                  type="button"
                  className="tf-icon-btn tf-icon-btn-danger nodrag nopan"
                  title={`Delete process ${code}`}
                  aria-label={`Delete process ${code}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteProcess(processId);
                  }}
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Encompassing container body visually wrapping child steps and internal decision paths */}
      <div className="tf-gf-stage-body" />
    </div>
  );
}

export function GranularStepNode({ id, data }: NodeProps<GranularStepFlowNode>) {
  const {
    stepKey,
    processId,
    processCode,
    colorAccent,
    orientation,
    stepIndex,
    totalStepsInStage,
    text,
    shape,
    isSelected,
    isStageSelected,
    isEmptyPlaceholder,
    onEditText,
    onInsertAfter,
    onMoveStep,
    onDeleteStep,
    onSelectStep,
    onChangeShape,
  } = data;

  const updateNodeInternals = useUpdateNodeInternals();
  const { editingStepKey, setEditingStepKey } = useContext(GranularEditContext);

  const isEditing = !isEmptyPlaceholder && editingStepKey === stepKey;
  const [draftText, setDraftText] = useState(text);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const cancelledRef = useRef(false);

  // Recompute handle anchors whenever orientation switches between LR and TB
  useEffect(() => {
    updateNodeInternals(id);
  }, [id, orientation, updateNodeInternals]);

  useEffect(() => {
    if (isEditing) {
      cancelledRef.current = false;
      setDraftText(text);
      requestAnimationFrame(() => {
        const el = inputRef.current;
        if (el) {
          el.focus();
          el.select();
        }
      });
    }
  }, [isEditing, text]);

  const commitEdit = useCallback(() => {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      return;
    }
    const trimmed = draftText.trim();
    setEditingStepKey(null);
    if (trimmed.length > 0 && trimmed !== text) {
      onEditText(processId, stepIndex, trimmed);
    }
  }, [draftText, onEditText, processId, setEditingStepKey, stepIndex, text]);

  const cancelEdit = useCallback(() => {
    cancelledRef.current = true;
    setDraftText(text);
    setEditingStepKey(null);
  }, [setEditingStepKey, text]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        commitEdit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancelEdit();
      }
    },
    [cancelEdit, commitEdit],
  );

  // 4-side perimeter handles (with ConnectionMode.Loose so any handle can branch to any handle):
  // - LR: step-in=Top, step-out=Bottom, handoff-in=Left, handoff-out=Right
  // - TB: step-in=Left, step-out=Right, handoff-in=Top, handoff-out=Bottom
  const stepInPos = orientation === 'LR' ? Position.Top : Position.Left;
  const stepOutPos = orientation === 'LR' ? Position.Bottom : Position.Right;
  const handoffInPos = orientation === 'LR' ? Position.Left : Position.Top;
  const handoffOutPos = orientation === 'LR' ? Position.Right : Position.Bottom;

  const accentStyle = { '--gf-accent': colorAccent } as CSSProperties;

  if (isEmptyPlaceholder) {
    return (
      <div
        className={`tf-gf-step tf-gf-step-empty ${isStageSelected ? 'tf-gf-step-stage-selected' : ''}`}
        style={accentStyle}
        data-process-id={processId}
        onClick={(e) => {
          e.stopPropagation();
          onInsertAfter(processId, -1);
        }}
      >
        <Handle
          id={GRANULAR_STEP_IN_HANDLE}
          type="target"
          position={stepInPos}
          className="tf-handle tf-gf-handle tf-gf-handle-in"
          style={{ opacity: 0 }}
        />
        <Handle
          id={GRANULAR_STEP_OUT_HANDLE}
          type="source"
          position={stepOutPos}
          className="tf-handle tf-handle-out tf-gf-handle tf-gf-handle-out"
          style={{ opacity: 0 }}
        />
        <Handle
          id={GRANULAR_HANDOFF_IN_HANDLE}
          type="target"
          position={handoffInPos}
          className="tf-handle tf-gf-handle tf-gf-handle-in"
        />
        <Handle
          id={GRANULAR_HANDOFF_OUT_HANDLE}
          type="source"
          position={handoffOutPos}
          className="tf-handle tf-handle-out tf-gf-handle tf-gf-handle-out"
        />
        <button
          type="button"
          className="tf-gf-empty-add-btn nodrag nopan"
          onClick={(e) => {
            e.stopPropagation();
            onInsertAfter(processId, -1);
          }}
        >
          <Plus size={14} />
          <span>Add first step</span>
        </button>
      </div>
    );
  }

  const shapeClass = `tf-gf-shape-${shape}`;
  const stepLabel = `${processCode}.${stepIndex + 1}`;
  const isFirstInStage = stepIndex === 0;
  const isLastInStage = stepIndex === totalStepsInStage - 1;
  const canMoveEarlier = !isFirstInStage;
  const canMoveLater = !isLastInStage;
  const isDecision = shape === 'decision';

  return (
    <div
      className={`tf-gf-step tf-gf-step-draggable ${shapeClass} ${isSelected ? 'tf-gf-step-selected' : ''} ${isStageSelected && !isSelected ? 'tf-gf-step-stage-selected' : ''} ${isEditing ? 'tf-gf-step-editing' : ''}`}
      style={accentStyle}
      data-step-key={stepKey}
      data-process-id={processId}
      onClick={(e) => {
        e.stopPropagation();
        if (!isEditing) {
          onSelectStep(stepKey, processId);
        }
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onSelectStep(stepKey, processId);
        setEditingStepKey(stepKey);
      }}
    >
      {/* 4 perimeter handles — drag from any handle to draw flow or decision branches */}
      <Handle
        id={GRANULAR_STEP_IN_HANDLE}
        type="target"
        position={stepInPos}
        className={`tf-handle tf-gf-handle tf-gf-handle-in ${isFirstInStage ? 'tf-gf-handle-subtle' : ''}`}
      />
      <Handle
        id={GRANULAR_STEP_OUT_HANDLE}
        type="source"
        position={stepOutPos}
        className={`tf-handle tf-handle-out tf-gf-handle ${isDecision ? 'tf-gf-handle-decision' : 'tf-gf-handle-out'} ${isLastInStage && !isDecision ? 'tf-gf-handle-subtle' : ''}`}
      />
      <Handle
        id={GRANULAR_HANDOFF_IN_HANDLE}
        type="target"
        position={handoffInPos}
        className={`tf-handle tf-gf-handle tf-gf-handle-in ${!isFirstInStage && !isDecision ? 'tf-gf-handle-subtle' : ''}`}
      />
      <Handle
        id={GRANULAR_HANDOFF_OUT_HANDLE}
        type="source"
        position={handoffOutPos}
        className={`tf-handle tf-handle-out tf-gf-handle ${isDecision ? 'tf-gf-handle-decision' : 'tf-gf-handle-out'} ${!isLastInStage && !isDecision ? 'tf-gf-handle-subtle' : ''}`}
      />

      <div className="tf-gf-step-head">
        <div className="tf-gf-step-badges">
          <GripVertical size={11} className="tf-gf-step-grip" aria-hidden="true" />
          <span className="tf-gf-step-num">{stepLabel}</span>
          {shape === 'start' && (
            <span className="tf-gf-step-shape-tag tf-gf-tag-start">
              <Play size={9} />
              <span>Start</span>
            </span>
          )}
          {shape === 'end' && (
            <span className="tf-gf-step-shape-tag tf-gf-tag-end">
              <CheckCircle2 size={10} />
              <span>End</span>
            </span>
          )}
          {isDecision && (
            <span className="tf-gf-step-shape-tag tf-gf-tag-decision">
              <GitFork size={10} />
              <span>Decision</span>
            </span>
          )}
        </div>

        <div className="tf-gf-step-actions nodrag nopan">
          {onChangeShape && (
            <button
              type="button"
              className={`tf-gf-step-action-btn ${isDecision ? 'tf-gf-step-action-decision-active' : ''}`}
              title={isDecision ? 'Switch to standard step' : 'Mark as Decision / Gate'}
              aria-label={`Toggle decision gate on ${stepLabel}`}
              onClick={(e) => {
                e.stopPropagation();
                onChangeShape(processId, stepIndex, isDecision ? 'process' : 'decision');
              }}
            >
              <GitFork size={11} />
            </button>
          )}

          <button
            type="button"
            className="tf-gf-step-action-btn"
            disabled={!canMoveEarlier}
            title="Move step earlier in sequence"
            aria-label={`Move ${stepLabel} earlier`}
            onClick={(e) => {
              e.stopPropagation();
              if (canMoveEarlier) onMoveStep(processId, stepIndex, -1);
            }}
          >
            {orientation === 'LR' ? <ChevronUp size={12} /> : <ChevronLeft size={12} />}
          </button>

          <button
            type="button"
            className="tf-gf-step-action-btn"
            disabled={!canMoveLater}
            title="Move step later in sequence"
            aria-label={`Move ${stepLabel} later`}
            onClick={(e) => {
              e.stopPropagation();
              if (canMoveLater) onMoveStep(processId, stepIndex, 1);
            }}
          >
            {orientation === 'LR' ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>

          <button
            type="button"
            className="tf-gf-step-action-btn"
            title="Edit step text"
            aria-label={`Edit ${stepLabel}`}
            onClick={(e) => {
              e.stopPropagation();
              onSelectStep(stepKey, processId);
              setEditingStepKey(stepKey);
            }}
          >
            <Pencil size={11} />
          </button>

          <button
            type="button"
            className="tf-gf-step-action-btn"
            title="Insert step after"
            aria-label={`Insert step after ${stepLabel}`}
            onClick={(e) => {
              e.stopPropagation();
              onInsertAfter(processId, stepIndex);
            }}
          >
            <Plus size={12} />
          </button>

          <button
            type="button"
            className="tf-gf-step-action-btn tf-gf-step-action-danger"
            title="Delete step"
            aria-label={`Delete ${stepLabel}`}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteStep(processId, stepIndex);
            }}
          >
            <X size={12} />
          </button>
        </div>
      </div>

      <div
        className="tf-gf-step-body"
        onClick={(e) => {
          if (isEditing) {
            e.stopPropagation();
            return;
          }
          if (isSelected) {
            e.stopPropagation();
            setEditingStepKey(stepKey);
          }
        }}
      >
        {isEditing ? (
          <div className="tf-gf-step-edit-wrap nodrag nopan" onClick={(e) => e.stopPropagation()}>
            <textarea
              ref={inputRef}
              className="tf-input tf-gf-step-input"
              aria-label={`Edit step ${stepLabel}`}
              rows={2}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={handleKeyDown}
            />
            <span className="tf-gf-step-edit-hint">Enter to save · Esc to cancel</span>
          </div>
        ) : (
          <div className="tf-gf-step-text" title="Drag to reposition · Double-click to edit">
            {text}
          </div>
        )}
      </div>
    </div>
  );
}
