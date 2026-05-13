import { ALL_INPUT_COLUMNS, type ColumnMap, type InputColumn } from "../shared/types.ts";

const SYNONYMS: Partial<Record<InputColumn, string[]>> = {
  title: ["title", "name", "exercise name", "exercise"],
  video: ["video", "video url", "youtube", "youtube url", "video link"],
  "Primary Modality": ["primary modality", "modality"],
  "Primary Muscle Group 1": ["primary muscle group 1", "muscle group 1", "muscle 1"],
  "Primary Muscle Group 2": ["primary muscle group 2", "muscle group 2", "muscle 2"],
  "Primary Muscle Group 3": ["primary muscle group 3", "muscle group 3", "muscle 3"],
  "Primary Movement Pattern 1": ["primary movement pattern 1", "movement pattern 1", "pattern 1"],
  "Primary Movement Pattern 2": ["primary movement pattern 2", "movement pattern 2", "pattern 2"],
  "Primary Movement Pattern 3": ["primary movement pattern 3", "movement pattern 3", "pattern 3"],
  Equipments: ["equipments", "equipment"],
  "Category Type": ["category type", "category"],
  Instructions: ["instructions", "instruction", "steps"],
};

export function autoDetectColumns(headers: string[]): ColumnMap {
  const normHeaders = headers.map((h) => normalize(h));
  const map: ColumnMap = {};
  for (const col of ALL_INPUT_COLUMNS) {
    const candidates = SYNONYMS[col] ?? [normalize(col)];
    let bestIdx = -1;
    let bestScore = Infinity;
    for (let i = 0; i < normHeaders.length; i++) {
      for (const cand of candidates) {
        const score = distance(normHeaders[i]!, normalize(cand));
        if (score < bestScore && score <= Math.max(2, Math.floor(cand.length * 0.2))) {
          bestScore = score;
          bestIdx = i;
        }
      }
    }
    if (bestIdx >= 0) map[col] = bestIdx;
  }
  return map;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[\s_\-/]+/g, " ").trim();
}

function distance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.includes(b) || b.includes(a)) return 1;
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(
        dp[i - 1]![j]! + 1,
        dp[i]![j - 1]! + 1,
        dp[i - 1]![j - 1]! + cost
      );
    }
  }
  return dp[m]![n]!;
}

export function requiredMissing(map: ColumnMap, required: InputColumn[]): InputColumn[] {
  return required.filter((col) => map[col] == null);
}

export function maxMappedIndex(map: ColumnMap): number {
  let max = -1;
  for (const v of Object.values(map)) {
    if (typeof v === "number" && v > max) max = v;
  }
  return max;
}
