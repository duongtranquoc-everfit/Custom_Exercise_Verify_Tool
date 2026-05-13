import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { AppState, ExerciseRow, JobStatus, RowStatus, SheetConfig, VerifyColumn } from "./types.ts";
import { STORAGE_KEY } from "./types.ts";

const chromeStorage = {
  getItem: async (name: string): Promise<string | null> => {
    const result = (await chrome.storage.local.get(name)) as Record<string, unknown>;
    const v = result[name];
    return typeof v === "string" ? v : null;
  },
  setItem: async (name: string, value: string): Promise<void> => {
    await chrome.storage.local.set({ [name]: value });
  },
  removeItem: async (name: string): Promise<void> => {
    await chrome.storage.local.remove(name);
  },
};

const initialState: AppState = {
  sheetConfig: null,
  rows: [],
  tab1: { selectedRowIdx: null, done: false },
  tab2: {
    jobStatus: "idle",
    geminiTabId: null,
    gemUrl: "",
    batchSize: 5,
    maxWaitMs: 90000,
    rowsInCurrentThread: 0,
    currentRowIdx: null,
    failures: {},
    done: false,
  },
};

type Actions = {
  setSheetConfig: (config: SheetConfig | null) => void;
  setRows: (rows: ExerciseRow[]) => void;
  mergeRowsFromSheet: (rows: ExerciseRow[]) => void;
  setActiveRow: (idx: number | null) => void;
  fillVideo: (idx: number, url: string) => void;
  skipRow: (idx: number) => void;
  verifyAllPendingVideos: () => void;
  setRowStatus: (idx: number, status: RowStatus) => void;
  applyVerifyResult: (idx: number, values: Partial<Record<VerifyColumn, string>>, needsReview: boolean) => void;
  editVerifyCell: (idx: number, col: VerifyColumn, value: string) => void;
  markFailure: (idx: number, error: string) => void;
  toggleRowSelected: (idx: number) => void;
  setAllSelected: (selected: boolean) => void;
  setSelectedWhere: (filter: (row: ExerciseRow) => boolean) => void;
  setTab1Done: (done: boolean) => void;
  setTab2Job: (patch: Partial<AppState["tab2"]>) => void;
  reset: () => void;
};

export type Store = AppState & Actions;

function nextPendingIdx(rows: ExerciseRow[], from: number): number | null {
  for (let i = from; i < rows.length; i++) {
    if (rows[i]!.status === "Pending") return i;
  }
  return null;
}

export const useStore = create<Store>()(
  persist(
    (set) => ({
      ...initialState,

      setSheetConfig: (config) => set({ sheetConfig: config }),

      setRows: (rows) =>
        set({
          rows,
          tab1: { selectedRowIdx: nextPendingIdx(rows, 0), done: false },
        }),

      mergeRowsFromSheet: (newRows) =>
        set((state) => {
          const existingByTitle = new Map(state.rows.map((r) => [r.title, r]));
          const merged: ExerciseRow[] = newRows.map((nr) => {
            const existing = existingByTitle.get(nr.title);
            if (!existing) return nr;
            return {
              ...existing,
              rowIndex: nr.rowIndex,
              title: nr.title,
              video: nr.video || existing.video,
              values: existing.status === "Pending" ? nr.values : existing.values,
            };
          });
          return {
            rows: merged,
            tab1: { selectedRowIdx: nextPendingIdx(merged, 0), done: state.tab1.done },
          };
        }),

      setActiveRow: (idx) =>
        set((state) => ({ tab1: { ...state.tab1, selectedRowIdx: idx } })),

      fillVideo: (idx, url) =>
        set((state) => {
          const rows = state.rows.map((r, i) =>
            i === idx ? { ...r, video: url, status: "Filled" as RowStatus, dirty: true } : r
          );
          const next = nextPendingIdx(rows, idx + 1);
          return { rows, tab1: { ...state.tab1, selectedRowIdx: next } };
        }),

      skipRow: (idx) =>
        set((state) => {
          const rows = state.rows.map((r, i) =>
            i === idx ? { ...r, status: "Skipped" as RowStatus } : r
          );
          const next = nextPendingIdx(rows, idx + 1);
          return { rows, tab1: { ...state.tab1, selectedRowIdx: next } };
        }),

      verifyAllPendingVideos: () =>
        set((state) => {
          const rows = state.rows.map((r) =>
            r.status === "Pending" && r.video ? { ...r, status: "Filled" as RowStatus } : r
          );
          return { rows, tab1: { ...state.tab1, selectedRowIdx: nextPendingIdx(rows, 0) } };
        }),

      setRowStatus: (idx, status) =>
        set((state) => ({
          rows: state.rows.map((r, i) => (i === idx ? { ...r, status } : r)),
        })),

      applyVerifyResult: (idx, values, needsReview) =>
        set((state) => ({
          rows: state.rows.map((r, i) =>
            i === idx
              ? {
                  ...r,
                  values: { ...r.values, ...values },
                  status: "Verified" as RowStatus,
                  needsReview,
                  selected: false,
                }
              : r
          ),
        })),

      editVerifyCell: (idx, col, value) =>
        set((state) => ({
          rows: state.rows.map((r, i) =>
            i === idx ? { ...r, values: { ...r.values, [col]: value }, dirty: true } : r
          ),
        })),

      toggleRowSelected: (idx) =>
        set((state) => ({
          rows: state.rows.map((r, i) => (i === idx ? { ...r, selected: !r.selected } : r)),
        })),

      setAllSelected: (selected) =>
        set((state) => ({
          rows: state.rows.map((r) => ({ ...r, selected })),
        })),

      setSelectedWhere: (filter) =>
        set((state) => ({
          rows: state.rows.map((r) => ({ ...r, selected: filter(r) })),
        })),

      markFailure: (idx, error) =>
        set((state) => ({
          tab2: {
            ...state.tab2,
            failures: {
              ...state.tab2.failures,
              [idx]: { count: (state.tab2.failures[idx]?.count ?? 0) + 1, lastError: error },
            },
          },
          rows: state.rows.map((r, i) =>
            i === idx
              ? { ...r, status: "Failed" as RowStatus, failureReason: error, selected: false }
              : r
          ),
        })),

      setTab1Done: (done) => set((state) => ({ tab1: { ...state.tab1, done } })),

      setTab2Job: (patch) => set((state) => ({ tab2: { ...state.tab2, ...patch } })),

      reset: () => set(initialState),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => chromeStorage),
      onRehydrateStorage: () => (state) => {
        if (state && state.tab2.jobStatus === "running") {
          state.tab2.jobStatus = "paused" as JobStatus;
        }
      },
    }
  )
);
