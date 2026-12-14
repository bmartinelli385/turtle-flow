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
  GRANULAR_LAYOUT,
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

export function GranularStageNode({ data }: NodeProps<GranularStageFlowNode>) {
  const {
    processId,
    code,
    name,
    systemType,
    stepCount,
    isSelected,
    colorAccent,
    orientation,
    onAddStep,
    onOpenTurtle,
    onDeleteProcess,
    onSelectStage,
  } = data;

  const isColumnHeader = orientation === 'LR';
  const stageStyle: CSSProperties & { '--gf-accent': string } = isColumnHeader
    ? {
        '--gf-accent': colorAccent,
        height: GRANULAR_LAYOUT.stageHeaderHeightLR,
        flexDirection: 'column',
        alignItems: 'stretch',
        justifyContent: 'center',
        gap: 6,
        padding: '8px 10px',
      }
    : {
        '--gf-accent': colorAccent,
        height: GRANULAR_LAYOUT.stageHeaderHeightTB,
      };

  if (isColumnHeader) {
    return (
      <div
        className={`tf-gf-stage ${isSelected ? 'tf-gf-stage-selected' : ''}`}
        style={stageStyle}
        data-process-id={processId}
        onClick={() => onSelectStage(processId)}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 6,
            minWidth: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
            <span className="tf-gf-stage-code">{code}</span>
            {systemType && (
              <span
                className="tf-gf-stage-domain"
                style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 86 }}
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
                <Trash2 size={12} />
              </button>
            )}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            minWidth: 0,
          }}
        >
          <span className="tf-gf-stage-name" title={name}>
            {name}
          </span>
          <span className="tf-gf-stage-count">
            {stepCount} {stepCount === 1 ? 'step' : 'steps'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`tf-gf-stage ${isSelected ? 'tf-gf-stage-selected' : ''}`}
      style={stageStyle}
      data-process-id={processId}
      onClick={() => onSelectStage(processId)}
    >
      <div className="tf-gf-stage-left">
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

  // 2D Swimlane handles:
  // - LR (stages L->R columns, steps T->B inside column):
  //     intra-stage: step-in = Top, step-out = Bottom
  //     cross-stage: handoff-in = Left, handoff-out = Right
  // - TB (stages T->B rows, steps L->R inside row):
  //     intra-stage: step-in = Left, step-out = Right
  //     cross-stage: handoff-in = Top, handoff-out = Bottom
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

  return (
    <div
      className={`tf-gf-step ${shapeClass} ${isSelected ? 'tf-gf-step-selected' : ''} ${isStageSelected && !isSelected ? 'tf-gf-step-stage-selected' : ''} ${isEditing ? 'tf-gf-step-editing' : ''}`}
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
      {/* Intra-stage sequential handles */}
      <Handle
        id={GRANULAR_STEP_IN_HANDLE}
        type="target"
        position={stepInPos}
        className="tf-handle tf-gf-handle tf-gf-handle-in"
        style={{ opacity: isFirstInStage ? 0 : 1 }}
      />
      <Handle
        id={GRANULAR_STEP_OUT_HANDLE}
        type="source"
        position={stepOutPos}
        className="tf-handle tf-handle-out tf-gf-handle tf-gf-handle-out"
        style={{ opacity: isLastInStage ? 0 : 1 }}
      />

      {/* Cross-stage handoff handles (also draggable to create new cross-stage links) */}
      <Handle
        id={GRANULAR_HANDOFF_IN_HANDLE}
        type="target"
        position={handoffInPos}
        className="tf-handle tf-gf-handle tf-gf-handle-in"
        style={{ opacity: isFirstInStage ? 1 : 0.25 }}
      />
      <Handle
        id={GRANULAR_HANDOFF_OUT_HANDLE}
        type="source"
        position={handoffOutPos}
        className="tf-handle tf-handle-out tf-gf-handle tf-gf-handle-out"
        style={{ opacity: isLastInStage ? 1 : 0.25 }}
      />

      <div className="tf-gf-step-head">
        <div className="tf-gf-step-badges">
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
          {shape === 'decision' && (
            <span className="tf-gf-step-shape-tag tf-gf-tag-decision">
              <GitFork size={10} />
              <span>Gate</span>
            </span>
          )}
        </div>

        <div className="tf-gf-step-actions nodrag nopan">
          <button
            type="button"
            className="tf-gf-step-action-btn"
            disabled={!canMoveEarlier}
            title="Move step earlier"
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
            title="Move step later"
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
          <div className="tf-gf-step-edit-wrap nodrag nopan">
            <textarea
              ref={inputRef}
              className="tf-input tf-gf-step-input nodrag nopan"
              rows={2}
              value={draftText}
              aria-label={`Edit text for ${stepLabel}`}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={commitEdit}
              onClick={(e) => e.stopPropagation()}
            />
            <div className="tf-gf-step-edit-hint">Enter to save · Esc to cancel</div>
          </div>
        ) : (
          <div className="tf-gf-step-text" title="Click selected step or double-click to edit">
            {text}
          </div>
        )}
      </div>
    </div>
  );
}
