import {
  batchUpdateValues,
  columnIndexToA1,
  getRevisionId,
  getSheetValues,
  tabRange,
  type ValueUpdate,
} from "./sheets.ts";
import { maxMappedIndex } from "./columnMap.ts";
import type {
  ColumnMap,
  ExerciseRow,
  InputColumn,
  SheetConfig,
  VerifyColumn,
} from "../shared/types.ts";

export type Conflict = {
  rowTitle: string;
  column: InputColumn;
  snapshotValue: string;
  currentSheetValue: string;
  proposedValue: string;
};

export type RowUpdate = {
  row: ExerciseRow;
  sheetRowIdx: number; // 0-based among data rows
  updates: Array<{ col: InputColumn; value: string }>;
};

export type DiffResult = {
  toWrite: RowUpdate[];
  conflicts: Conflict[];
  skipped: Array<{ rowTitle: string; reason: string }>;
  currentSheetSnapshot: ExerciseRow[];
  newRevisionId: string | null;
};

export async function computeDiff(args: {
  config: SheetConfig;
  localRows: ExerciseRow[];
  rowFilter: (row: ExerciseRow) => boolean;
  columnsToWrite: InputColumn[];
  valueOf: (row: ExerciseRow, col: InputColumn) => string;
}): Promise<DiffResult> {
  const { config, localRows, rowFilter, columnsToWrite, valueOf } = args;
  const { columnMap } = config;
  const lastCol = Math.max(maxMappedIndex(columnMap), 0);
  const range = tabRange(config.tabName, lastCol);
  const grid = await getSheetValues(config.spreadsheetId, range);
  const newRevisionId = await getRevisionId(config.spreadsheetId);

  const dataRows = grid.slice(1);

  const titleColIdx = columnMap.title;
  if (titleColIdx == null) {
    throw new Error("title column not mapped");
  }

  const sheetRowsByTitle = new Map<string, { sheetRowIdx: number; cells: string[] }>();
  const duplicateTitles = new Set<string>();
  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i] ?? [];
    const title = (row[titleColIdx] ?? "").toString().trim();
    if (!title) continue;
    if (sheetRowsByTitle.has(title)) {
      duplicateTitles.add(title);
    } else {
      sheetRowsByTitle.set(title, { sheetRowIdx: i, cells: row });
    }
  }

  const snapshotByTitle = new Map(config.snapshotRows.map((r) => [r.title, r]));

  const toWrite: RowUpdate[] = [];
  const conflicts: Conflict[] = [];
  const skipped: DiffResult["skipped"] = [];

  for (const localRow of localRows) {
    if (!rowFilter(localRow)) continue;
    const title = localRow.title;
    if (duplicateTitles.has(title)) {
      skipped.push({ rowTitle: title, reason: "ambiguous title (duplicate)" });
      continue;
    }
    const target = sheetRowsByTitle.get(title);
    if (!target) {
      skipped.push({ rowTitle: title, reason: "title not found in sheet" });
      continue;
    }

    const updates: RowUpdate["updates"] = [];
    const snapshotRow = snapshotByTitle.get(title);

    for (const col of columnsToWrite) {
      const colIdx = columnMap[col];
      if (colIdx == null) continue;
      const proposed = valueOf(localRow, col);
      const currentSheetValue = (target.cells[colIdx] ?? "").toString();
      const snapshotValue = readSnapshotCell(snapshotRow, col);

      if (proposed === currentSheetValue) continue;

      if (currentSheetValue !== snapshotValue) {
        conflicts.push({
          rowTitle: title,
          column: col,
          snapshotValue,
          currentSheetValue,
          proposedValue: proposed,
        });
      }

      updates.push({ col, value: proposed });
    }

    if (updates.length > 0) {
      toWrite.push({ row: localRow, sheetRowIdx: target.sheetRowIdx, updates });
    }
  }

  return {
    toWrite,
    conflicts,
    skipped,
    currentSheetSnapshot: gridToSnapshot(grid, columnMap),
    newRevisionId,
  };
}

export async function applyWriteback(args: {
  config: SheetConfig;
  toWrite: RowUpdate[];
}): Promise<{ writtenTitles: string[] }> {
  const { config, toWrite } = args;
  const valueUpdates: ValueUpdate[] = [];

  for (const entry of toWrite) {
    for (const u of entry.updates) {
      const colIdx = config.columnMap[u.col];
      if (colIdx == null) continue;
      const a1Col = columnIndexToA1(colIdx);
      const a1Row = entry.sheetRowIdx + 2; // +1 for header, +1 because A1 is 1-indexed
      const cellRange = `'${config.tabName.replace(/'/g, "''")}'!${a1Col}${a1Row}`;
      valueUpdates.push({ range: cellRange, values: [[u.value]] });
    }
  }

  await batchUpdateValues(config.spreadsheetId, valueUpdates);
  return { writtenTitles: toWrite.map((e) => e.row.title) };
}

export function dropConflicts(toWrite: RowUpdate[], conflictsToSkip: Set<string>): RowUpdate[] {
  return toWrite
    .map((entry) => ({
      ...entry,
      updates: entry.updates.filter((u) => !conflictsToSkip.has(`${entry.row.title}::${u.col}`)),
    }))
    .filter((entry) => entry.updates.length > 0);
}

export function conflictKey(c: { rowTitle: string; column: InputColumn }): string {
  return `${c.rowTitle}::${c.column}`;
}

function readSnapshotCell(row: ExerciseRow | undefined, col: InputColumn): string {
  if (!row) return "";
  if (col === "title") return row.title;
  if (col === "video") return row.video;
  return (row.values as Record<string, string | undefined>)[col] ?? "";
}

function gridToSnapshot(grid: string[][], map: ColumnMap): ExerciseRow[] {
  if (grid.length <= 1) return [];
  const data = grid.slice(1);
  const rows: ExerciseRow[] = [];
  const titleIdx = map.title;
  const videoIdx = map.video;
  if (titleIdx == null || videoIdx == null) return [];
  for (let i = 0; i < data.length; i++) {
    const raw = data[i] ?? [];
    const title = (raw[titleIdx] ?? "").toString().trim();
    if (!title) continue;
    const values: Partial<Record<VerifyColumn, string>> = {};
    for (const [col, idx] of Object.entries(map)) {
      if (col === "title" || col === "video") continue;
      if (typeof idx !== "number") continue;
      values[col as VerifyColumn] = (raw[idx] ?? "").toString();
    }
    rows.push({
      rowIndex: i + 1,
      title,
      video: (raw[videoIdx] ?? "").toString(),
      values,
      status: "Pending",
      dirty: false,
      selected: true,
    });
  }
  return rows;
}
