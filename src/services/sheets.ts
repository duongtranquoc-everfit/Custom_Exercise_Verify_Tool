import { authedFetch } from "./auth.ts";

const SHEETS_BASE = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE_BASE = "https://www.googleapis.com/drive/v3/files";

export type SheetTab = {
  sheetId: number;
  title: string;
  index: number;
};

export type SpreadsheetMeta = {
  spreadsheetId: string;
  title: string;
  tabs: SheetTab[];
};

export class SheetsApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export function parseSheetUrl(url: string): { spreadsheetId: string; gid?: number } {
  const trimmed = url.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!match || !match[1]) {
    throw new Error("Invalid Google Sheet URL");
  }
  const gidMatch = trimmed.match(/[#&?]gid=(\d+)/);
  return {
    spreadsheetId: match[1],
    gid: gidMatch && gidMatch[1] ? parseInt(gidMatch[1], 10) : undefined,
  };
}

export async function getSpreadsheetMeta(spreadsheetId: string): Promise<SpreadsheetMeta> {
  const url = `${SHEETS_BASE}/${spreadsheetId}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title,index)`;
  const res = await authedFetch(url);
  if (!res.ok) {
    throw new SheetsApiError(res.status, await safeText(res));
  }
  const data = (await res.json()) as {
    spreadsheetId: string;
    properties: { title: string };
    sheets: Array<{ properties: { sheetId: number; title: string; index: number } }>;
  };
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties.title,
    tabs: data.sheets.map((s) => s.properties).sort((a, b) => a.index - b.index),
  };
}

export async function getRevisionId(spreadsheetId: string): Promise<string | null> {
  const url = `${DRIVE_BASE}/${spreadsheetId}?fields=headRevisionId`;
  const res = await authedFetch(url);
  if (!res.ok) {
    if (res.status === 403 || res.status === 404) return null;
    throw new SheetsApiError(res.status, await safeText(res));
  }
  const data = (await res.json()) as { headRevisionId?: string };
  return data.headRevisionId ?? null;
}

export async function getSheetValues(
  spreadsheetId: string,
  range: string
): Promise<string[][]> {
  const url = `${SHEETS_BASE}/${spreadsheetId}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`;
  const res = await authedFetch(url);
  if (!res.ok) {
    throw new SheetsApiError(res.status, await safeText(res));
  }
  const data = (await res.json()) as { values?: unknown[][] };
  return (data.values ?? []).map((row) => row.map((cell) => stringify(cell)));
}

export type ValueUpdate = { range: string; values: string[][] };

export async function batchUpdateValues(
  spreadsheetId: string,
  updates: ValueUpdate[]
): Promise<void> {
  if (updates.length === 0) return;
  const url = `${SHEETS_BASE}/${spreadsheetId}/values:batchUpdate`;
  const res = await authedFetch(url, {
    method: "POST",
    body: JSON.stringify({
      valueInputOption: "RAW",
      data: updates,
    }),
  });
  if (!res.ok) {
    throw new SheetsApiError(res.status, await safeText(res));
  }
}

export function columnIndexToA1(idx: number): string {
  let n = idx + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function rowToA1Range(tabName: string, rowIndex0: number, colIndex0: number, colCount = 1): string {
  const colStart = columnIndexToA1(colIndex0);
  const colEnd = columnIndexToA1(colIndex0 + colCount - 1);
  const row = rowIndex0 + 1;
  return `'${tabName.replace(/'/g, "''")}'!${colStart}${row}:${colEnd}${row}`;
}

export function tabRange(tabName: string, lastColumnIndex0: number): string {
  const lastCol = columnIndexToA1(lastColumnIndex0);
  return `'${tabName.replace(/'/g, "''")}'!A1:${lastCol}`;
}

function stringify(cell: unknown): string {
  if (cell == null) return "";
  if (typeof cell === "string") return cell;
  return String(cell);
}

async function safeText(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data?.error?.message) return `Sheets API ${res.status}: ${data.error.message}`;
    return `Sheets API ${res.status}: ${JSON.stringify(data)}`;
  } catch {
    return `Sheets API ${res.status}`;
  }
}
