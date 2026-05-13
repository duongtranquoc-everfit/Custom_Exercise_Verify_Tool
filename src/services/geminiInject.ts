/**
 * Functions executed via chrome.scripting.executeScript on the Gemini tab.
 * They must be self-contained — no imports, no closures over outer state — because
 * the runtime serializes them and re-evaluates inside the target page context.
 */

export function clearInputScript() {
  try {
    const editor = document.querySelector(".ql-editor.textarea") as HTMLElement | null;
    if (!editor) return { ok: true as const };
    editor.innerHTML = "";
    const removeButtons = document.querySelectorAll(
      'button[aria-label="Remove file"], button[aria-label="Remove image"]'
    );
    removeButtons.forEach((btn) => (btn as HTMLButtonElement).click());
    return { ok: true as const };
  } catch (e: any) {
    return { ok: false as const, error: e?.message ?? String(e) };
  }
}

export function waitForEditorReadyScript(maxWaitMs: number) {
  return new Promise<{ ok: boolean; error?: string }>((resolve) => {
    const start = Date.now();
    const poll = setInterval(() => {
      const editor = document.querySelector(".ql-editor.textarea") as HTMLElement | null;
      const sendBtn = document.querySelector("button.send-button") as HTMLButtonElement | null;
      if (editor && sendBtn) {
        clearInterval(poll);
        resolve({ ok: true });
        return;
      }
      if (Date.now() - start > maxWaitMs) {
        clearInterval(poll);
        resolve({ ok: false, error: "Editor / Send button not ready after timeout" });
      }
    }, 500);
  });
}

export function injectTextScript(text: string) {
  try {
    const editor = document.querySelector(".ql-editor.textarea") as HTMLElement | null;
    if (!editor) return { ok: false as const, error: "Editor not found" };
    editor.focus();
    document.execCommand("insertText", false, text);
    return { ok: true as const };
  } catch (e: any) {
    return { ok: false as const, error: e?.message ?? String(e) };
  }
}

export function clickSendScript() {
  return new Promise<{ ok: boolean; error?: string }>((resolve) => {
    let elapsed = 0;
    const maxWait = 10000;
    const pollInterval = 500;
    const poll = setInterval(() => {
      const btn = document.querySelector("button.send-button") as HTMLButtonElement | null;
      if (!btn) {
        elapsed += pollInterval;
        if (elapsed >= maxWait) {
          clearInterval(poll);
          resolve({ ok: false, error: "Send button not found after 10s" });
        }
        return;
      }
      if (btn.getAttribute("aria-disabled") === "true") {
        elapsed += pollInterval;
        if (elapsed >= maxWait) {
          clearInterval(poll);
          resolve({ ok: false, error: "Send button still disabled after 10s" });
        }
        return;
      }
      clearInterval(poll);
      btn.click();
      resolve({ ok: true });
    }, pollInterval);
  });
}

export function waitForResponseScript(maxWaitMs: number) {
  return new Promise<{
    ok: boolean;
    text?: string;
    tables?: Array<{ headers: string[]; rows: string[][] }>;
    error?: string;
  }>((resolve) => {
    const initialContainers = document.querySelectorAll("structured-content-container");
    const countBefore = initialContainers.length;
    const startTime = Date.now();
    const pollInterval = 1000;
    const idleGraceMs = 45000;
    const fastResponseFallbackMs = 8000;

    let sawStopButton = false;
    let stopButtonGoneAt: number | null = null;

    function extractFromLatestContainer() {
      const all = document.querySelectorAll("structured-content-container");
      const latest = all[all.length - 1] as HTMLElement | undefined;
      const text = latest?.innerText ?? "";
      const tables: Array<{ headers: string[]; rows: string[][] }> = [];
      if (latest) {
        const tableEls = latest.querySelectorAll("table");
        tableEls.forEach((tbl) => {
          const headerCells = tbl.querySelectorAll("thead th, thead td");
          const headers: string[] =
            headerCells.length > 0
              ? Array.from(headerCells).map((c) => (c as HTMLElement).innerText.trim())
              : [];
          let bodyRows = Array.from(tbl.querySelectorAll("tbody tr"));
          if (bodyRows.length === 0) bodyRows = Array.from(tbl.querySelectorAll("tr"));
          const rows: string[][] = [];
          for (const tr of bodyRows) {
            const cells = Array.from(tr.querySelectorAll("td"));
            if (cells.length === 0) continue;
            rows.push(cells.map((c) => (c as HTMLElement).innerText.trim()));
          }
          if (headers.length === 0 && bodyRows.length > 0) {
            const firstRow = bodyRows[0];
            if (firstRow) {
              const firstCells = firstRow.querySelectorAll("th, td");
              if (firstCells.length > 0) {
                headers.push(...Array.from(firstCells).map((c) => (c as HTMLElement).innerText.trim()));
                rows.shift();
              }
            }
          }
          tables.push({ headers, rows });
        });
      }
      return { text, tables };
    }

    const poll = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const stopBtn = document.querySelector('button[aria-label="Stop response"]');
      const currentContainers = document.querySelectorAll("structured-content-container");
      const hasNewContainer = currentContainers.length > countBefore;

      if (stopBtn) {
        sawStopButton = true;
        stopButtonGoneAt = null;
      } else if (sawStopButton && stopButtonGoneAt === null) {
        stopButtonGoneAt = Date.now();
      }

      if (sawStopButton && !stopBtn && hasNewContainer) {
        clearInterval(poll);
        resolve({ ok: true, ...extractFromLatestContainer() });
        return;
      }

      if (!sawStopButton && hasNewContainer && elapsed > fastResponseFallbackMs) {
        clearInterval(poll);
        resolve({ ok: true, ...extractFromLatestContainer() });
        return;
      }

      if (stopButtonGoneAt !== null && Date.now() - stopButtonGoneAt > idleGraceMs) {
        clearInterval(poll);
        resolve({ ok: false, error: "Stop button vanished but no response container appeared" });
        return;
      }

      if (elapsed >= maxWaitMs) {
        clearInterval(poll);
        if (hasNewContainer) {
          resolve({ ok: true, ...extractFromLatestContainer() });
        } else {
          resolve({ ok: false, error: `Response timeout after ${Math.round(maxWaitMs / 1000)}s` });
        }
      }
    }, pollInterval);
  });
}
