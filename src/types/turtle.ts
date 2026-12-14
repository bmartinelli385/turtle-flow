export type CatalogCategory = 'io' | 'resource' | 'people' | 'method' | 'criteria';

export type NonIoCatalogCategory = Exclude<CatalogCategory, 'io'>;

export type SystemDomain = 'Manufacturing' | 'Business' | 'Quality / QA' | 'Support';

export const SYSTEM_TYPES: readonly SystemDomain[] = [
  'Manufacturing',
  'Business',
  'Quality / QA',
  'Support',
] as const;

export type TurtleLegField = 'inputs' | 'outputs' | 'resources' | 'people' | 'methods' | 'criteria';

export type NonIoProcessField = 'resources' | 'people' | 'methods' | 'criteria';

export interface CatalogItem {
  id: string;
  category: CatalogCategory;
  name: string;
  detail: string;
}

export interface ProcessStep {
  id: string;
  code: string;
  name: string;
  systemType: SystemDomain | string;
  owner: string;
  description: string;
  activities: string[];
  inputs: string[];
  outputs: string[];
  resources: string[];
  people: string[];
  methods: string[];
  criteria: string[];
  hidden?: boolean;
}

export interface ManualLink {
  id: string;
  sourceProcessId: string;
  sourceOutputId: string;
  targetProcessId: string;
  targetInputId: string;
  label?: string;
}

export interface ProcessSystem {
  systemName: string;
  catalog: CatalogItem[];
  processes: ProcessStep[];
  manualLinks?: ManualLink[];
  granularLayout?: GranularLayoutState;
}

export interface ProjectRecord {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  system: ProcessSystem;
}

export type TemplateKey = 'electronics_mfg' | 'manufacturing' | 'business' | 'blank';

export type WorkspaceMode = 'flow' | 'utilization';
export type FlowViewMode = 'canvas' | 'turtle' | 'flowchart';
export type UtilizationViewMode = 'graph' | 'matrix';
export type NodeShowMode = 'IO_HANDLES' | 'FULL_TURTLE' | 'SHELL_ONLY';
export type UtilCategoryFilter = 'all' | CatalogCategory;
export type UtilSortMode = 'most_used' | 'least_used' | 'alpha';

export interface AutoLinkDeleteDraft {
  sourceProcessId: string;
  targetProcessId: string;
  itemId: string;
  itemName: string;
}

export type ActiveModal =
  | { kind: 'none' }
  | { kind: 'new_process'; prelinkOutputId?: string }
  | { kind: 'new_project' }
  | { kind: 'registry'; category: CatalogCategory }
  | { kind: 'audit' }
  | { kind: 'rename_system' }
  | { kind: 'confirm_delete_autolink'; draft: AutoLinkDeleteDraft }
  | { kind: 'confirm_delete_process'; processId: string };

export interface CategoryMeta {
  key: CatalogCategory;
  label: string;
  shortLabel: string;
  colorExpr: string;
  placeholder: string;
  detailPlaceholder: string;
}

export const CATEGORY_META: Record<CatalogCategory, CategoryMeta> = {
  io: {
    key: 'io',
    label: 'Inputs / Outputs',
    shortLabel: 'I/O Items',
    colorExpr: 'var(--chart-1, #38bdf8)',
    placeholder: 'Select existing or type new I/O item...',
    detailPlaceholder: 'e.g., Form, Spec, Material, Record',
  },
  resource: {
    key: 'resource',
    label: 'With What (Resources)',
    shortLabel: 'Resources',
    colorExpr: 'var(--chart-3, #f59e0b)',
    placeholder: 'Select or add equipment, tool, software...',
    detailPlaceholder: 'e.g., Machine ID, Software, Facility',
  },
  people: {
    key: 'people',
    label: 'Who (People)',
    shortLabel: 'People',
    colorExpr: 'var(--chart-4, #34d399)',
    placeholder: 'Select or add role, skill, certification...',
    detailPlaceholder: 'e.g., Role skill / certification required',
  },
  method: {
    key: 'method',
    label: 'How (Methods)',
    shortLabel: 'Methods',
    colorExpr: 'var(--chart-5, #fb7185)',
    placeholder: 'Select or add SOP, work instruction, checklist...',
    detailPlaceholder: 'e.g., SOP Rev / Standard reference',
  },
  criteria: {
    key: 'criteria',
    label: 'Criteria / Measures',
    shortLabel: 'Criteria / KPIs',
    colorExpr: 'var(--chart-6, #22d3ee)',
    placeholder: 'Select or add KPI, target, tolerance...',
    detailPlaceholder: 'e.g., Target threshold & review cadence',
  },
};

export const OUTPUT_COLOR = 'var(--chart-2, #4ade80)';

export function fieldToCategory(field: TurtleLegField): CatalogCategory {
  if (field === 'inputs' || field === 'outputs') return 'io';
  if (field === 'resources') return 'resource';
  if (field === 'people') return 'people';
  if (field === 'methods') return 'method';
  return 'criteria';
}

export function nonIoCategoryToField(category: NonIoCatalogCategory): NonIoProcessField {
  if (category === 'resource') return 'resources';
  if (category === 'people') return 'people';
  if (category === 'method') return 'methods';
  return 'criteria';
}

export interface ProcessLink {
  id: string;
  sourceProcessId: string;
  targetProcessId: string;
  item: CatalogItem;
  targetItem?: CatalogItem;
  manual?: boolean;
  manualLinkId?: string;
  customLabel?: string;
}

export interface SystemAnalysis {
  catalogMap: Record<string, CatalogItem>;
  producersByItem: Map<string, ProcessStep[]>;
  consumersByItem: Map<string, ProcessStep[]>;
  links: ProcessLink[];
}

export interface CatalogUsage {
  processes: ProcessStep[];
  asInput: ProcessStep[];
  asOutput: ProcessStep[];
  total: number;
}

export interface ConnectorSource {
  processId: string;
  outputId?: string;
  createNewOutput?: boolean;
}

export interface ConnectorDraft {
  sourceProcessId?: string;
  sourceOutputId?: string;
  targetProcessId?: string;
  targetInputId?: string;
  createNewOutput?: boolean;
  createNewInput?: boolean;
}

export interface WeaveConnectionParams {
  sourceProcessId: string;
  /** Existing catalog ID to use as source output, or undefined when creating/matching by name */
  sourceOutputId?: string;
  /** New (or existing-by-name) output name when creating an output on sourceProcess */
  newSourceOutputName?: string;
  targetProcessId: string;
  /** Existing catalog ID to use as target input, or undefined when creating/matching */
  targetInputId?: string;
  /** New (or existing-by-name) input name when creating an input on targetProcess */
  newTargetInputName?: string;
  /** When true, reuse the resolved source output item as target input (auto-link) */
  linkSameItem?: boolean;
  /** Optional custom label when creating a manual cross-name link */
  label?: string;
}

import type { HeatAuraMetrics } from '../lib/heatmap';

export interface ProcessNodeData extends Record<string, unknown> {
  process: ProcessStep;
  catalogMap: Record<string, CatalogItem>;
  showMode: NodeShowMode;
  shellFlowchartMode?: boolean;
  utilizationMode?: boolean;
  matchedCount?: number;
  isActiveHighlighted: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  heatmapEnabled?: boolean;
  heatMetrics?: HeatAuraMetrics;
  connectorMode?: boolean;
  connectorSource?: ConnectorSource | null;
  onConnectorPickOutput?: (processId: string, outputId: string) => void;
  onConnectorPickInput?: (processId: string, inputId: string) => void;
  onConnectorPickNewOutput?: (processId: string) => void;
  onConnectorPickNewInput?: (processId: string) => void;
  onOpenTurtle: (processId: string) => void;
  onDeleteProcess?: (processId: string) => void;
  onJumpUtilization: (itemId: string) => void;
}

export interface ResourceHubNodeData extends Record<string, unknown> {
  item: CatalogItem;
  usedCount: number;
  totalProcesses: number;
  isActiveHighlighted: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  heatmapEnabled?: boolean;
  heatMetrics?: HeatAuraMetrics;
}

export interface AnimatedEdgeData extends Record<string, unknown> {
  label: string;
  items: CatalogItem[];
  categoryColor: string;
  isHighlighted: boolean;
  isDimmed: boolean;
  edgeKind: 'io_flow' | 'manual_io_flow' | 'utilization';
  manualLinkId?: string;
  sourceProcessId?: string;
  targetProcessId?: string;
  autoLinkItemId?: string;
  isFlowchartEdge?: boolean;
  flowchartTooltip?: string;
  stepFlowLinkId?: string;
  autoStepEdgeKey?: string;
  branchType?: GranularBranchType;
  onDeleteManualLink?: (manualLinkId: string) => void;
  onRequestDeleteAutoLink?: (draft: AutoLinkDeleteDraft) => void;
  onDeleteStepFlowLink?: (linkId: string) => void;
  onCycleStepFlowBranch?: (linkId: string) => void;
  onSuppressAutoStepEdge?: (edgeKey: string) => void;
  onHoverEdge?: (edgeId: string | null) => void;
}

export interface NewProcessDraft {
  code: string;
  name: string;
  systemType: string;
  owner: string;
  description: string;
  prelinkOutputId?: string;
}

export type FlowchartOrientation = 'LR' | 'TB';

export type GranularStepShape = 'start' | 'end' | 'decision' | 'process';

export type GranularBranchType = 'default' | 'yes' | 'no' | 'rework';

export interface GranularStageBoxLayout {
  x: number;
  y: number;
  width?: number;
  height?: number;
}

export interface GranularStepFlowLink {
  id: string;
  sourceProcessId: string;
  sourceStepIndex: number;
  targetProcessId: string;
  targetStepIndex: number;
  label?: string;
  branchType?: GranularBranchType;
  sourceHandle?: string;
  targetHandle?: string;
}

export interface GranularLayoutState {
  stagePositions?: Record<string, GranularStageBoxLayout>;
  stepPositions?: Record<string, { x: number; y: number }>;
  stepShapes?: Record<string, GranularStepShape>;
  customStepLinks?: GranularStepFlowLink[];
  suppressedStepEdges?: string[];
}

export interface GranularStageNodeData extends Record<string, unknown> {
  processId: string;
  code: string;
  name: string;
  systemType: SystemDomain | string;
  owner: string;
  stepCount: number;
  isSelected: boolean;
  colorAccent: string;
  orientation: FlowchartOrientation;
  laneWidth: number;
  laneHeight: number;
  headerHeight: number;
  minBoxWidth: number;
  minBoxHeight: number;
  hasCustomStepPositions?: boolean;
  onAddStep: (processId: string) => void;
  onOpenTurtle: (processId: string) => void;
  onDeleteProcess?: (processId: string) => void;
  onSelectStage: (processId: string) => void;
  onResizeStage?: (processId: string, box: GranularStageBoxLayout) => void;
  onTidyStage?: (processId: string) => void;
}

export interface GranularStepNodeData extends Record<string, unknown> {
  stepKey: string;
  processId: string;
  processCode: string;
  processName: string;
  processDomain: SystemDomain | string;
  colorAccent: string;
  orientation: FlowchartOrientation;
  stepIndex: number;
  totalStepsInStage: number;
  text: string;
  shape: GranularStepShape;
  shapeOverride?: GranularStepShape;
  isSelected: boolean;
  isStageSelected: boolean;
  isEmptyPlaceholder?: boolean;
  onEditText: (processId: string, stepIndex: number, nextText: string) => void;
  onInsertAfter: (processId: string, afterIndex: number) => void;
  onMoveStep: (processId: string, stepIndex: number, direction: -1 | 1) => void;
  onDeleteStep: (processId: string, stepIndex: number) => void;
  onSelectStep: (stepKey: string, processId: string) => void;
  onOpenTurtle: (processId: string) => void;
  onChangeShape?: (processId: string, stepIndex: number, shape?: GranularStepShape) => void;
}

