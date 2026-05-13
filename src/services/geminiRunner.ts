import { useStore } from "../shared/store.ts";
import type { ExerciseRow } from "../shared/types.ts";
import { formatInputTable, parseOutputTable } from "./geminiFormat.ts";
import {
  clearInputScript,
  clickSendScript,
  injectTextScript,
  waitForEditorReadyScript,
  waitForResponseScript,
} from "./geminiInject.ts";

export type RunnerCallbacks = {
  onProgress?: (msg: string) => void;
  onError?: (msg: string) => void;
};

let active: { abort: () => void } | null = null;

export function isRunnerActive(): boolean {
  return active != null;
}

export async function startRunner(cb: RunnerCallbacks = {}): Promise<void> {
  if (active) return;
  let abortRequested = false;
  active = { abort: () => (abortRequested = true) };

  let consecutiveFails = 0;

  try {
    useStore.getState().setTab2Job({ jobStatus: "running" });

    while (!abortRequested) {
      const state = useStore.getState();
      if (state.tab2.jobStatus !== "running") break;

      const idx = nextRowToProcess(state.rows);
      if (idx == null) {
        cb.onProgress?.("All rows processed");
        break;
      }

      useStore.getState().setTab2Job({ currentRowIdx: idx });

      let tabId = await ensureGeminiTab();
      if (tabId == null) {
        cb.onError?.("Gem URL is empty. Set it in Settings.");
        break;
      }

      const t2 = useStore.getState().tab2;
      if (t2.batchSize > 0 && t2.rowsInCurrentThread >= t2.batchSize) {
        cb.onProgress?.(`Batch limit ${t2.batchSize} reached — opening new thread...`);
        tabId = await rotateThread(tabId);
        useStore.getState().setTab2Job({ rowsInCurrentThread: 0, geminiTabId: tabId });
      }

      const row = useStore.getState().rows[idx]!;
      cb.onProgress?.(`Processing row ${idx + 1}: ${row.title}`);

      const success = await processOne(tabId, row, cb);

      if (success) {
        consecutiveFails = 0;
        useStore.getState().setTab2Job({
          rowsInCurrentThread: useStore.getState().tab2.rowsInCurrentThread + 1,
        });
      } else {
        consecutiveFails++;
        if (consecutiveFails >= 3) {
          cb.onError?.("3 rows failed in a row — pausing job. Check Gemini state.");
          break;
        }
        // After a failure, rotate to a fresh thread so the next row starts clean.
        cb.onProgress?.("Failure detected — rotating to fresh thread...");
        tabId = await rotateThread(tabId);
        useStore.getState().setTab2Job({ rowsInCurrentThread: 0, geminiTabId: tabId });
      }
    }
  } finally {
    const finalStatus = useStore.getState().tab2.jobStatus;
    if (finalStatus === "running") {
      useStore.getState().setTab2Job({ jobStatus: "paused", currentRowIdx: null });
    }
    active = null;
  }
}

export function pauseRunner(): void {
  if (active) active.abort();
  useStore.getState().setTab2Job({ jobStatus: "paused" });
}

function nextRowToProcess(rows: ExerciseRow[]): number | null {
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    if (r.selected === false) continue;
    if (!r.video) continue;
    // Terminal states — never run again, even if user re-ticks.
    if (r.status === "Verified" || r.status === "Done" || r.status === "Skipped") continue;
    // Failed allowed only if user explicitly re-ticked (auto-untick already happens on failure).
    return i;
  }
  return null;
}

async function ensureGeminiTab(): Promise<number | null> {
  const t2 = useStore.getState().tab2;
  if (!t2.gemUrl) return null;
  if (t2.geminiTabId != null) {
    try {
      const tab = await chrome.tabs.get(t2.geminiTabId);
      if (tab && tab.url && tab.url.startsWith("https://gemini.google.com")) return tab.id!;
    } catch {
      // Tab gone — fall through to open new.
    }
  }
  const tab = await chrome.tabs.create({ url: t2.gemUrl, active: false });
  await waitForTabComplete(tab.id!);
  await sleep(2000);
  useStore.getState().setTab2Job({ geminiTabId: tab.id ?? null });
  return tab.id ?? null;
}

async function rotateThread(currentTabId: number): Promise<number> {
  const t2 = useStore.getState().tab2;
  await chrome.tabs.update(currentTabId, { url: t2.gemUrl });
  await waitForTabComplete(currentTabId);
  await sleep(5000);
  // Poll until editor + send button are present (Gemini SPA can take several seconds).
  await execOnTab(currentTabId, waitForEditorReadyScript, [20000]);
  await sleep(1000);
  return currentTabId;
}

async function waitForTabComplete(tabId: number): Promise<void> {
  return new Promise((resolve) => {
    let elapsed = 0;
    const check = async () => {
      try {
        const tab = await chrome.tabs.get(tabId);
        if (tab.status === "complete") {
          resolve();
          return;
        }
      } catch {
        resolve();
        return;
      }
      elapsed += 500;
      if (elapsed > 30000) {
        resolve();
        return;
      }
      setTimeout(check, 500);
    };
    check();
  });
}

async function processOne(tabId: number, row: ExerciseRow, cb: RunnerCallbacks): Promise<boolean> {
  const idx = useStore.getState().rows.findIndex((r) => r.title === row.title);
  if (idx < 0) return false;
  const maxWaitMs = useStore.getState().tab2.maxWaitMs;

  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await execOnTab(tabId, clearInputScript, []);
      await sleep(300);

      const tableText = formatInputTable(row);
      const injectRes = (await execOnTab(tabId, injectTextScript, [tableText])) as
        | { ok: true }
        | { ok: false; error: string };
      if (!injectRes.ok) throw new Error(injectRes.error);

      const sendRes = (await execOnTab(tabId, clickSendScript, [])) as { ok: boolean; error?: string };
      if (!sendRes.ok) throw new Error(sendRes.error ?? "Send failed");

      const waitRes = (await execOnTab(tabId, waitForResponseScript, [maxWaitMs])) as {
        ok: boolean;
        text?: string;
        tables?: Array<{ headers: string[]; rows: string[][] }>;
        error?: string;
      };
      if (!waitRes.ok) throw new Error(waitRes.error ?? "Response wait failed");

      const parsed = parseOutputTable(
        { text: waitRes.text ?? "", tables: waitRes.tables },
        row.title
      );
      if (!parsed.ok) {
        console.warn(
          `[CET] Parse failed for "${row.title}". Raw response:\n`,
          waitRes.text,
          "\nTables:",
          waitRes.tables
        );
        throw new Error(parsed.error);
      }

      useStore.getState().applyVerifyResult(idx, parsed.values, parsed.needsReview);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      cb.onError?.(`Row ${idx + 1} attempt ${attempt} failed: ${msg}`);
      if (attempt < maxAttempts) {
        const backoff = attempt === 1 ? 5000 : 15000;
        await sleep(backoff);
      } else {
        useStore.getState().markFailure(idx, msg);
        return false;
      }
    }
  }
  return false;
}

async function execOnTab<T>(
  tabId: number,
  fn: (...args: any[]) => T | Promise<T>,
  args: any[]
): Promise<T> {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: fn as any,
    args,
  });
  return results[0]?.result as T;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
