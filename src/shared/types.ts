export const VERIFY_COLUMNS = [
  "Primary Modality",
  "Primary Muscle Group 1",
  "Primary Muscle Group 2",
  "Primary Muscle Group 3",
  "Primary Movement Pattern 1",
  "Primary Movement Pattern 2",
  "Primary Movement Pattern 3",
  "Equipments",
  "Category Type",
  "Instructions",
] as const;

export type VerifyColumn = (typeof VERIFY_COLUMNS)[number];

export const ALL_INPUT_COLUMNS = ["title", "video", ...VERIFY_COLUMNS] as const;
export type InputColumn = (typeof ALL_INPUT_COLUMNS)[number];

export const MODALITY_VALUES = [
  "Strength",
  "Mobility",
  "Activation",
  "Conditioning",
  "Power",
  "Cardio",
  "Agility",
  "Myofascial Release",
  "Yoga",
] as const;

export const MUSCLE_GROUP_VALUES = [
  "Biceps",
  "Chest",
  "Core",
  "Forearms",
  "Full Body",
  "Glutes",
  "Hamstrings",
  "Hip & Groin",
  "Lower Back",
  "Lower Body",
  "Lower Leg",
  "Mid Back",
  "Quads",
  "Shoulders",
  "Triceps",
  "Upper Back & Neck",
  "Upper Body",
] as const;

export const MOVEMENT_PATTERN_VALUES = [
  "Carry / Gait",
  "Core Bracing",
  "Core Flexion / Extension",
  "Core Rotation",
  "Locomotion",
  "Lower Body Hinge",
  "Lower Body Push",
  "Upper Body Horizontal Pull",
  "Upper Body Horizontal Push",
  "Upper Body Vertical Pull",
  "Upper Body Vertical Push",
] as const;

export const CATEGORY_TYPE_VALUES = [
  "Strength",
  "Bodyweight",
  "Timed",
  "Distance (Short)",
  "Distance (Long)",
] as const;

export type RowStatus = "Pending" | "Filled" | "Skipped" | "Verified" | "Failed" | "Done";

export type ExerciseRow = {
  rowIndex: number;
  title: string;
  video: string;
  values: Partial<Record<VerifyColumn, string>>;
  status: RowStatus;
  dirty: boolean;
  selected: boolean;
  failureReason?: string;
  needsReview?: boolean;
};

export type ColumnMap = Partial<Record<InputColumn, number>>;

export type SheetConfig = {
  spreadsheetId: string;
  spreadsheetTitle: string;
  tabName: string;
  columnMap: ColumnMap;
  revisionId: string | null;
  snapshotRows: ExerciseRow[];
};

export type Tab1State = {
  selectedRowIdx: number | null;
  done: boolean;
};

export type JobStatus = "idle" | "running" | "paused";

export type Tab2State = {
  jobStatus: JobStatus;
  geminiTabId: number | null;
  gemUrl: string;
  batchSize: number;
  maxWaitMs: number;
  rowsInCurrentThread: number;
  currentRowIdx: number | null;
  failures: Record<number, { count: number; lastError: string }>;
  done: boolean;
};

export type AppState = {
  sheetConfig: SheetConfig | null;
  rows: ExerciseRow[];
  tab1: Tab1State;
  tab2: Tab2State;
};

export const STORAGE_KEY = "cet:state";

export type RuntimeMessage =
  | { type: "videoCaptured"; url: string }
  | { type: "verifyJobUpdate"; status: JobStatus; rowIdx?: number };
