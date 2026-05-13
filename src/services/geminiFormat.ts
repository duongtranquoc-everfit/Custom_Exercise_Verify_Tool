import {
  CATEGORY_TYPE_VALUES,
  MODALITY_VALUES,
  MOVEMENT_PATTERN_VALUES,
  MUSCLE_GROUP_VALUES,
  VERIFY_COLUMNS,
  type ExerciseRow,
  type VerifyColumn,
} from "../shared/types.ts";

const INPUT_HEADER: ReadonlyArray<string> = ["title", "video", ...VERIFY_COLUMNS];

export function formatInputTable(row: ExerciseRow): string {
  const cells: string[] = [
    cleanCell(row.title),
    cleanCell(row.video),
    ...VERIFY_COLUMNS.map((col) => cleanCell(row.values[col] ?? "")),
  ];
  const header = `| ${INPUT_HEADER.join(" | ")} |`;
  const separator = `| ${INPUT_HEADER.map(() => "---").join(" | ")} |`;
  const data = `| ${cells.map((c) => (c === "" ? "—" : c)).join(" | ")} |`;
  return [header, separator, data].join("\n");
}

function cleanCell(value: string): string {
  return value.replace(/\r?\n/g, " <br> ").replace(/\|/g, "\\|").trim();
}

export type ParseResult =
  | { ok: true; values: Partial<Record<VerifyColumn, string>>; needsReview: boolean }
  | { ok: false; error: string };

export type ResponsePayload = {
  text: string;
  tables?: Array<{ headers: string[]; rows: string[][] }>;
};

const ENUM_MAP: Partial<Record<VerifyColumn, ReadonlyArray<string>>> = {
  "Primary Modality": MODALITY_VALUES,
  "Primary Muscle Group 1": MUSCLE_GROUP_VALUES,
  "Primary Muscle Group 2": MUSCLE_GROUP_VALUES,
  "Primary Muscle Group 3": MUSCLE_GROUP_VALUES,
  "Primary Movement Pattern 1": MOVEMENT_PATTERN_VALUES,
  "Primary Movement Pattern 2": MOVEMENT_PATTERN_VALUES,
  "Primary Movement Pattern 3": MOVEMENT_PATTERN_VALUES,
  "Category Type": CATEGORY_TYPE_VALUES,
};

export function parseOutputTable(payload: ResponsePayload, expectedTitle: string): ParseResult {
  // Prefer HTML-rendered tables when available — Gemini renders markdown tables as <table>,
  // and innerText loses pipe characters.
  if (payload.tables && payload.tables.length > 0) {
    for (const tbl of payload.tables) {
      const lower = tbl.headers.map((h) => normalize(h));
      if (lower.some((h) => h.includes("primary modality")) && lower.some((h) => h === "title" || h.includes("title"))) {
        const result = parseTableData(tbl.headers, tbl.rows, expectedTitle);
        if (result) return result;
      }
    }
    // No matching table — fall through to text parsing.
  }
  return parseTableFromText(payload.text, expectedTitle);
}

function parseTableData(headers: string[], rows: string[][], expectedTitle: string): ParseResult | null {
  const headerMap = new Map<string, number>();
  headers.forEach((c, i) => headerMap.set(normalize(c), i));
  const titleColIdx = headerMap.get("title");
  if (titleColIdx == null) return null;

  const dataRow = pickMatchingRow(rows, titleColIdx, expectedTitle);
  if (!dataRow) return { ok: false, error: "No data row matching title found in HTML table" };

  return mapRowToVerifyValues(headerMap, dataRow);
}

function parseTableFromText(text: string, expectedTitle: string): ParseResult {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  let headerIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.startsWith("|")) continue;
    const lower = line.toLowerCase();
    if (lower.includes("title") && lower.includes("primary modality")) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx < 0) return { ok: false, error: "No table header found in response" };

  const headerCells = splitPipeRow(lines[headerIdx]!);
  const headerMap = new Map<string, number>();
  headerCells.forEach((c, i) => headerMap.set(normalize(c), i));

  const dataRows: string[][] = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.startsWith("|")) break;
    if (/^\|\s*-+/.test(line)) continue;
    dataRows.push(splitPipeRow(line));
  }

  const titleColIdx = headerMap.get("title");
  if (titleColIdx == null) return { ok: false, error: "Title column missing in header" };

  const matched = pickMatchingRow(dataRows, titleColIdx, expectedTitle);
  if (!matched) return { ok: false, error: "No data row matching title found" };

  return mapRowToVerifyValues(headerMap, matched);
}

function pickMatchingRow(rows: string[][], titleColIdx: number, expectedTitle: string): string[] | null {
  const expectedNorm = normalize(expectedTitle);
  const tol = Math.max(2, Math.floor(expectedTitle.length * 0.15));
  let best: { row: string[]; d: number } | null = null;
  for (const row of rows) {
    const cell = (row[titleColIdx] ?? "").trim();
    if (!cell) continue;
    const cellNorm = normalize(cell);
    if (cellNorm === expectedNorm) return row;
    if (cellNorm.includes(expectedNorm) || expectedNorm.includes(cellNorm)) {
      const d = Math.abs(cellNorm.length - expectedNorm.length);
      if (!best || d < best.d) best = { row, d };
    }
    const lev = levenshtein(cellNorm, expectedNorm);
    if (lev <= tol && (!best || lev < best.d)) best = { row, d: lev };
  }
  if (best) return best.row;
  return rows[0] ?? null; // last-resort: first data row
}

function mapRowToVerifyValues(headerMap: Map<string, number>, dataCells: string[]): ParseResult {
  const values: Partial<Record<VerifyColumn, string>> = {};
  let needsReview = false;
  for (const col of VERIFY_COLUMNS) {
    const colIdx = headerMap.get(normalize(col));
    if (colIdx == null) continue;
    const raw = (dataCells[colIdx] ?? "").trim();
    if (raw === "" || raw === "—" || raw === "-") {
      values[col] = "";
      continue;
    }
    const enumList = ENUM_MAP[col];
    if (enumList) {
      const matched = matchEnum(raw, enumList);
      if (matched) {
        values[col] = matched;
      } else {
        values[col] = raw;
        needsReview = true;
      }
    } else {
      values[col] = unescapeCell(raw);
    }
  }
  return { ok: true, values, needsReview };
}

function splitPipeRow(line: string): string[] {
  const trimmed = line.replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split(/(?<!\\)\|/).map((c) => c.trim());
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[\s_\-/&]+/g, " ").trim();
}

function unescapeCell(s: string): string {
  return s.replace(/\\\|/g, "|").replace(/\s*<br>\s*/gi, "\n").trim();
}

function matchEnum(raw: string, list: ReadonlyArray<string>): string | null {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  for (const v of list) if (v === cleaned) return v;
  const norm = normalize(cleaned);
  for (const v of list) if (normalize(v) === norm) return v;
  let best: { v: string; d: number } | null = null;
  for (const v of list) {
    const d = levenshtein(norm, normalize(v));
    if (d <= 2 && (!best || d < best.d)) best = { v, d };
  }
  return best?.v ?? null;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
    }
  }
  return dp[m]![n]!;
}
