import type { RuntimeMessage } from "../shared/types.ts";

const CONTEXT_MENU_ID = "useVideoForSelectedRow";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: "Use this video for selected row",
      contexts: ["page", "video", "link"],
      documentUrlPatterns: ["*://*.youtube.com/watch*"],
    });
  });

  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((err) => {
    console.error("[CET] setPanelBehavior failed:", err);
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;
  const url = tab?.url ?? info.pageUrl;
  if (!url) return;

  const normalized = normalizeYoutubeUrl(url);
  if (!normalized) {
    await broadcast({ type: "videoCaptured", url: "" });
    return;
  }

  await broadcast({ type: "videoCaptured", url: normalized });
});

function normalizeYoutubeUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (!u.hostname.endsWith("youtube.com")) return null;
    const v = u.searchParams.get("v");
    if (!v) return null;
    return `https://www.youtube.com/watch?v=${v}`;
  } catch {
    return null;
  }
}

async function broadcast(msg: RuntimeMessage): Promise<void> {
  try {
    await chrome.runtime.sendMessage(msg);
  } catch {
    // No listeners (side panel closed) — ignore.
  }
}

chrome.runtime.onStartup.addListener(async () => {
  const result = (await chrome.storage.local.get("cet:state")) as Record<string, unknown>;
  const raw = result["cet:state"];
  if (typeof raw !== "string") return;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.state?.tab2?.jobStatus === "running") {
      parsed.state.tab2.jobStatus = "paused";
      await chrome.storage.local.set({ "cet:state": JSON.stringify(parsed) });
    }
  } catch (err) {
    console.error("[CET] onStartup state coerce failed:", err);
  }
});
