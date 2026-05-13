## 1. Project Setup

- [ ] 1.1 Init Bun project, TypeScript config, folder structure cho Manifest V3 extension
- [ ] 1.2 Tạo manifest.json với permissions: `identity`, `contextMenus`, `activeTab`, `storage`, `unlimitedStorage`, `sidePanel`, `scripting`, `tabs`. Host: `sheets.googleapis.com/*`, `*.youtube.com/*`, `gemini.google.com/*`. OAuth2 client_id placeholder.
- [ ] 1.3 Setup build pipeline (`build.ts`) cho 3 entry points: background SW, content script (gemini), side panel HTML+TSX.
- [ ] 1.4 Install deps: `react`, `react-dom`, `@mantine/core`, `@mantine/hooks`, `@mantine/notifications`, `@mantine/form`, `zustand`.
- [ ] 1.5 Tạo OAuth2 Client ID mới trong GCP Console + paste vào manifest.

## 2. Shared State (Zustand)

- [ ] 2.1 Define types `ExerciseRow`, `SheetConfig`, `Tab1State`, `Tab2State`, `JobStatus`.
- [ ] 2.2 Tạo `useExerciseStore` Zustand với persist middleware → `chrome.storage.local` key `cet:state`.
- [ ] 2.3 Implement actions: `connectSheet`, `setActiveRow`, `fillVideo`, `skipRow`, `markDone(tab)`, `startVerify`, `pauseVerify`, `resumeVerify`, `applyVerifyResult`, `editVerifyCell`.
- [ ] 2.4 Background SW subscribe storage changes; side panel subscribe Zustand reactive.

## 3. Google Auth + Sheets Service

- [ ] 3.1 Implement `getAuthToken()` qua `chrome.identity.getAuthToken({ interactive })` với scope `spreadsheets`.
- [ ] 3.2 Implement `removeAndRefreshToken()` cho 401 retry path.
- [ ] 3.3 Implement `parseSheetUrl(url)` → `{ spreadsheetId, gid? }`.
- [ ] 3.4 Implement `getSpreadsheetMeta(id)` → trả tabs[] + revisionId (qua Drive Files API hoặc Sheets metadata).
- [ ] 3.5 Implement `getSheetValues(id, tabName, range)` → 2D array.
- [ ] 3.6 Implement `batchUpdateValues(id, updates[])` cho write back.
- [ ] 3.7 Auto-detect column header (fuzzy match canonical names).
- [ ] 3.8 Manual column mapping UI fallback.

## 4. Side Panel UI Skeleton

- [ ] 4.1 Side Panel HTML entry + React root + Mantine Provider + Notifications.
- [ ] 4.2 `App.tsx` với Mantine Tabs (Video Fill, Gemini Verify). Disable tab 2 nếu `tab1.done = false`.
- [ ] 4.3 Component `SheetConnect` (URL input + Connect button + tab dropdown + column mapping).
- [ ] 4.4 Component `RowTable` (row list with status badges, active highlight, Copy title icon).
- [ ] 4.5 Component `ProgressBar` + Toolbar (`Skip Row`, `Write Back`, status counters).
- [ ] 4.6 Settings drawer (Gem URL, batch size slider, max wait ms).

## 5. Tab 1 — Video Fill

- [ ] 5.1 Background: register `chrome.contextMenus.create` cho `youtube.com/watch*` với title "Use this video for selected row".
- [ ] 5.2 Background: `onClicked` handler — đọc `tab.url`, validate, normalize, sendMessage(`videoCaptured`, url) sang side panel.
- [ ] 5.3 Side panel: nhận `videoCaptured` → check `activeRow != null` → silent overwrite + status `Filled` + auto-advance next Pending. Nếu null → toast "Please select a row first".
- [ ] 5.4 Component: Copy title button mỗi row → `navigator.clipboard.writeText(title)` + toast.
- [ ] 5.5 Skip Row button → status `Skipped` + auto-advance.
- [ ] 5.6 Auto-advance helper: tìm row `Pending` đầu tiên top-down theo index. Hết → active = null + show banner "All rows ready".
- [ ] 5.7 Write Back: chỉ enable khi 0 rows `Pending`. Click → invoke conflict-aware writeback (xem §7).
- [ ] 5.8 Khi Write Back success → set `tab1.done = true` → unlock Tab 2.

## 6. Tab 2 — Gemini Verify

- [ ] 6.1 Content script (`src/content/gemini.ts`) inject vào `gemini.google.com`. Export functions: `injectText`, `clickSend`, `waitForResponse`, `getLastResponseText` (gọi qua `executeScript` từ background).
- [ ] 6.2 Background: `openOrFindGeminiTab(gemUrl)` → tạo / focus tab Gemini, lưu `geminiTabId`.
- [ ] 6.3 Background: `formatInputTable(row)` → markdown 12 cột.
- [ ] 6.4 Background: `processOneRow(row, config)` flow: inject → send → wait → grab text → return.
- [ ] 6.5 Background: `parseOutputTable(rawText)` lenient parser → 10 verify cols.
- [ ] 6.6 Background: `normalizeEnum(value, list)` fuzzy match. Unknown → mark needs review.
- [ ] 6.7 Background: job runner loop — for each Pending row: check batchSize → rotate thread nếu cần → processOneRow → retry (max 2, backoff 5s/15s) → applyResult → broadcast progress.
- [ ] 6.8 Side panel: Start / Pause / Resume buttons. Progress bar `X / Y` + ETA.
- [ ] 6.9 Side panel: Refresh from Sheet button → re-fetch rows merging giữ nguyên status.
- [ ] 6.10 Inline edit: 10 verify cells = Mantine `Select` (enum) hoặc `Textarea` (Instructions). Validate enum.
- [ ] 6.11 Write Back: chỉ enable khi 0 rows `Pending` và `jobStatus = idle`. Click → conflict-aware writeback 10 cols.
- [ ] 6.12 Khi Write Back success → set `tab2.done = true`.

## 7. Sheet Write-back Conflict Detection

- [ ] 7.1 Implement `fetchCurrentSheetState(config)` → trả `{ rowsByTitle, revisionId }`.
- [ ] 7.2 Implement `diffWriteback(snapshot, currentRows, localRows, columns)` → trả `{ safe[], conflicts[], skipped[] }`.
- [ ] 7.3 Modal `ConflictReview` hiển thị conflict list (title, column, snapshot value, current value, new value).
- [ ] 7.4 User confirm → batchUpdateValues(safe + confirmedConflicts). Skipped log toast.
- [ ] 7.5 Update snapshot + revisionId sau write back thành công.

## 8. Pipeline State + Resume

- [ ] 8.1 Persist Zustand store qua `chrome.storage.local`. Throttle write ≤ 1/s.
- [ ] 8.2 Background `chrome.runtime.onStartup` + `onInstalled` → load state. Nếu `tab2.jobStatus = "running"` → set `paused`.
- [ ] 8.3 Side panel mount → hydrate Zustand từ storage.
- [ ] 8.4 "Reset all" button (Settings) → clear storage + reload.

## 9. Polish

- [ ] 9.1 Mantine theme custom (primary color, font).
- [ ] 9.2 Empty states ("Connect a sheet to start").
- [ ] 9.3 Error toasts cho mọi API call fail.
- [ ] 9.4 Loading states (skeleton table khi fetch sheet).
- [ ] 9.5 Keyboard shortcut: `Esc` deselect active row.

## 10. Test

- [ ] 10.1 Smoke: connect public sheet sample, fetch 5 rows, render trong table.
- [ ] 10.2 Tab 1: select row, navigate YouTube watch, right-click → confirm URL fill + auto-advance.
- [ ] 10.3 Tab 1: write back → verify cột video updated trong sheet.
- [ ] 10.4 Tab 2: chạy 5 rows trên Gem thật → verify parse output đúng + 10 cột fill.
- [ ] 10.5 Tab 2: batch rotation tại row 6 (batchSize=5) → verify thread mới mở.
- [ ] 10.6 Tab 2: pause / resume mid-job.
- [ ] 10.7 Resume: đóng browser khi đang chạy → mở lại → state restore + status paused.
- [ ] 10.8 Conflict: edit sheet ngoài extension → write back → verify modal liệt kê conflict.
- [ ] 10.9 Token expire: revoke trong GCP → trigger 401 → retry refresh → success.
