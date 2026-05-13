## Context

Chrome Extension Manifest V3 hợp nhất 2 quy trình thủ công của Everfit Custom Exercise team: (1) tìm và gán YouTube video URL cho từng exercise, (2) verify và enrich exercise metadata qua Gemini Gem (Thinking mode). Extension đóng vai trò orchestrator giữa Google Sheet (source of truth) ↔ YouTube (capture) ↔ Gemini (enrich).

Pattern thừa kế:
- **Food Image Pipeline** (`download_images_urls/`) — Google OAuth + Sheets API + context menu capture + Sheet write-back.
- **MacroSnap Crawler** (`MacroSnap-Automation/`) — Side Panel + content script vào `gemini.google.com` + `structured-content-container` polling + batch rotation.

### Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                     SIDE PANEL  (Mantine + React)                │
│  ┌────────────┐  ┌──────────────────────────────────────────┐  │
│  │ Tab 1      │  │ Sheet URL [_______] [Connect]            │  │
│  │ Video Fill │  │ Tab: dropdown   Map columns...           │  │
│  │            │  │ ┌──────────────────────────────────────┐ │  │
│  │ Tab 2      │  │ │ # │title │video │status │ [Copy] │ │  │
│  │ 🔒 Verify  │  │ │ 1 │Bench │http..│Filled │  📋    │ │  │
│  └────────────┘  │ │ 2▸│Squat │  —   │Pending│  📋    │ │  │
│                  │ └──────────────────────────────────────┘ │  │
│                  │ Progress 1/200  [Skip] [Write Back]       │  │
│                  └──────────────────────────────────────────┘  │
└──────┬──────────────────────────────────┬───────────────────────┘
       │ chrome.runtime.sendMessage       │
       ▼                                  ▼
┌──────────────────────┐  ┌────────────────────────────────────────┐
│ BACKGROUND  SW       │  │ CONTEXT MENU  (registered globally)    │
│ - OAuth flow         │  │ - "Use this video for selected row"    │
│ - Sheets API calls   │  │ - Trigger only on youtube.com/watch*   │
│ - Gemini job runner  │  └────────────────┬───────────────────────┘
│ - chrome.storage     │                   │ onClicked
│ - Conflict diff      │                   ▼
└──────┬───────────────┘  ┌────────────────────────────────────────┐
       │                  │ background reads tab.url → sends to SP │
       │                  └────────────────────────────────────────┘
       │ chrome.scripting.executeScript
       ▼
┌──────────────────────────────────────────────────────────────────┐
│         CONTENT SCRIPT  (gemini.google.com)                       │
│  - Insert markdown table into .ql-editor.textarea                 │
│  - Click button.send-button                                       │
│  - Poll structured-content-container count                        │
│  - Wait button[aria-label="Stop response"] vanish                 │
│  - Extract response innerText → return                            │
│  - Open new thread (/app/new) on batch rotation                   │
└──────────────────────────────────────────────────────────────────┘
```

### Data Flow

```
Tab 1 (Video Fill)
─────────────────
[Connect Sheet] → Sheets API GET → rows[] + revisionId → storage
[User clicks row N] → activeRowIndex = N
[User on YouTube] → right-click → contextMenu.onClicked
  → background reads tab.url → sendMessage(SP, "videoCaptured", url)
  → SP updates rows[activeRow].video = url, status = Filled
  → activeRow = next Pending
[User clicks Write Back] → diff vs snapshot → Sheets API batchUpdate(video col only)
  → status all Done → unlock Tab 2

Tab 2 (Gemini Verify)
─────────────────────
[Tab 2 unlocked] → reuse rows from Tab 1 state
[User clicks Start] → background runner loop:
  for row in pending_rows:
    if rowsInThread >= batchSize: openNewThread()
    formatInputTable(row) → executeScript(injectAndSend)
    executeScript(waitForResponse)
    parseOutputTable(response) → row.{10 verify cols} = parsed
    status = Verified
    rowsInThread++
[User edits cell] → row update in state
[User clicks Write Back] → diff vs snapshot → Sheets API batchUpdate(10 cols)
  → all rows status Done
```

## Goals / Non-Goals

**Goals**
- Hợp nhất 2 quy trình thành 1 extension, 2 tab tuần tự.
- Resume sau crash / browser close.
- Conflict detection trước write back.
- Reuse battle-tested Gemini DOM selectors từ MacroSnap.
- Inline edit verify columns để user fix Gemini output trước khi commit.

**Non-Goals**
- Không integrate Gemini API (no budget).
- Không auto-search YouTube — user vẫn search thủ công, extension chỉ capture URL.
- Không multi-tab parallelism — 1 row tại 1 thời điểm cho Tab 2.
- Không hỗ trợ CSV / XLSX local file (Sheet là nguồn duy nhất).
- Không suggest / validate Gemini output bằng rule engine — chỉ enum check.
- Không write status về sheet — status chỉ trong extension state.

## Decisions

### 1. Side Panel + 2 tabs

**Chọn: Mantine `Tabs` segmented bên trong Side Panel.**
- Side Panel persist khi user qua YouTube / Gemini tab khác (popup sẽ đóng).
- 2 tab segments thay vì 2 routes — đơn giản state share.
- Tab 2 disabled (`disabled={!tab1Done}`) cho đến khi Tab 1 Write Back success.

### 2. State management

**Chọn: Zustand store + chrome.storage.local middleware.**
- Single source of truth: `useExerciseStore` chứa `sheetConfig`, `rows[]`, `tab1Selected`, `tab2JobState`.
- Mỗi mutation persist sync sang `chrome.storage.local` qua middleware.
- Background SW đọc cùng key để sync với side panel.

### 3. Google OAuth

**Chọn: `chrome.identity.getAuthToken({ interactive: true })` với OAuth2 client ID mới.**
- Scopes: `https://www.googleapis.com/auth/spreadsheets` (read + write).
- Token cached. Khi 401 → `removeCachedAuthToken` + retry once.
- Không dùng Drive scope (không upload file).

### 4. Right-click capture flow

**Chọn: contextMenus API + tab.url, không dùng content script.**
- `chrome.contextMenus.create({ id: "useVideo", title: "Use this video for selected row", contexts: ["page", "video", "link"], documentUrlPatterns: ["*://*.youtube.com/watch*"] })`
- `chrome.contextMenus.onClicked` → đọc `tab.url` → check `youtube.com/watch?v=` → bóc `v=` param → reconstruct canonical URL `https://www.youtube.com/watch?v=ID` → gửi message sang side panel.
- Lý do: không cần content script trên YouTube → nhẹ, không bị YouTube SPA navigation phá.

### 5. Active row + auto-advance

**Chọn: First Pending auto-select on data load. Sau mỗi fill / skip → tìm next Pending top-down.**
- Khi user click row khác → override active.
- Hết Pending → active = null, banner "All rows ready, click Write Back".

### 6. Gemini DOM Selectors

Reuse MacroSnap đã proven (`src/background/index.ts`):

| Element            | Selector                                | Method                      |
|--------------------|-----------------------------------------|-----------------------------|
| Text editor        | `.ql-editor.textarea`                   | `execCommand('insertText')` |
| Send button        | `button.send-button`                    | `.click()`                  |
| Send disabled      | `aria-disabled="true"`                  | wait + retry                |
| Response container | `structured-content-container`          | count delta                 |
| Streaming check    | `button[aria-label="Stop response"]`    | wait vanish                 |
| New thread         | navigate to `https://gemini.google.com/app/new` | `chrome.tabs.update` |

### 7. Input format for Gemini

**Chọn: Markdown table 12 cột.**
- Columns: `title | video | Primary Modality | Primary Muscle Group 1 | Primary Muscle Group 2 | Primary Muscle Group 3 | Primary Movement Pattern 1 | Primary Movement Pattern 2 | Primary Movement Pattern 3 | Equipments | Category Type | Instructions`
- Empty cells render `—` để Gemini không nhầm là cell trống cuối row.
- Multi-line `Instructions` → escape newline thành `<br>`.

### 8. Output parsing

**Chọn: Lenient markdown table parser + enum normalize.**
- Tìm dòng đầu chứa `|` và header chuẩn → split `|` → trim → map về 10 verify keys.
- Skip header separator row (`|---|---|`).
- Nhận row đầu tiên có ≥10 cell + cell title match input title (fuzzy ignore case).
- Normalize enum values via fuzzy match against canonical list (Modality, Muscle Group, Movement Pattern, Category Type). Unknown value → log warn + giữ raw + mark row `Verified` nhưng badge ⚠️ "review".
- Parse fail → retry. Vẫn fail → status `Failed`.

### 9. Batch rotation

**Chọn: `batchSize` rows mỗi thread, mở thread mới khi `rowsInCurrentThread >= batchSize`.**
- MacroSnap pattern verbatim. Default 5, slider 1-20.
- Khi rotate → `chrome.tabs.update(geminiTabId, { url: "https://gemini.google.com/gem/<gemId>" })` → sleep 5s page load → reset counter.
- Gem URL user paste — bóc Gem ID từ URL, dùng để rotate về đúng Gem.

### 10. Retry policy

**Chọn: Max 2 retries per row, exponential backoff 5s / 15s.**
- Retry triggers: response timeout (60s no `structured-content-container`), parse fail, `Stop response` không xuất hiện sau send.
- Retry trong cùng thread (không rotate).
- 3 fails liên tiếp → pause toàn bộ job + toast "Job paused, check Gemini state".

### 11. Inline edit

**Chọn: Mantine `Select` cho enum cols, `Textarea` cho Instructions.**
- 10 verify cells editable. Title + video readonly.
- Validation: enum cols phải thuộc canonical list. Empty allowed cho secondary cols (Muscle Group 2/3, Movement Pattern 2/3).
- Edit không trigger auto write-back — chỉ mutate state.

### 12. Sheet write-back conflict detection

**Chọn: revisionId snapshot + per-cell diff confirm.**
- Khi load: lưu `revisionId` (Sheets API metadata) + snapshot `originalRows[]`.
- Khi user click Write Back:
  1. Fetch sheet hiện tại + new `revisionId`.
  2. Nếu `revisionId` không đổi → safe write toàn bộ.
  3. Nếu đổi → match theo title:
     - Title không tồn tại trong sheet hiện tại → skip + log.
     - Cell đích trong sheet hiện tại khác snapshot → flag conflict.
  4. Nếu có conflict → modal liệt kê N rows, columns nào sẽ bị overwrite, user confirm hoặc cancel.
- Match theo title (case-sensitive exact). Title duplicate → skip + log "ambiguous title".

### 13. Resume scope

**Chọn: Persist tất cả runtime state vào `chrome.storage.local` key `cet:state`.**

```ts
{
  sheetConfig: { spreadsheetId, tabName, columnMap, revisionId },
  rows: ExerciseRow[],          // includes status per row
  tab1: { selectedRowIdx, done: bool },
  tab2: {
    jobStatus: "idle" | "running" | "paused",
    geminiTabId, gemUrl, batchSize,
    rowsInCurrentThread, currentRowIdx,
    failures: { rowIdx → { count, lastError } }
  }
}
```

- Background SW đọc state khi onStartup, restore Tab 2 job nếu trước đó `running` → set `paused` chờ user resume.

## Risks / Trade-offs

| Risk | Mitigation |
|------|------------|
| Google đổi Gemini DOM selectors | Selectors tập trung trong `src/services/geminiSelectors.ts`. Dùng `aria-label` / `data-test-id` ưu tiên. Smoke test selector khi connect Gemini tab. |
| YouTube SPA navigation đổi tab.url chậm | Đọc `tab.url` tại thời điểm `onClicked` (đã trigger sau navigation). Fallback: extract `v=` param robust nếu URL có hash / extra params. |
| Gemini Thinking mode tốn lâu hơn standard | `maxWaitMs` tăng default 90s (vs MacroSnap 60s). Cấu hình được trong settings. |
| Output table format drift | Lenient parser + retry + raw-text fallback. Reviewer flag ⚠️ trong UI. |
| 200 rows × 5MB Gemini response → vượt chrome.storage limit (10MB) | Chỉ lưu 10 cột parsed (compact JSON), không lưu raw response. `unlimitedStorage` permission. |
| Sheet column header user gõ sai chính tả | Auto-detect fuzzy + manual mapping fallback (dropdown). |
| Token expire giữa job dài | Background runner check token trước mỗi Sheets API call, refresh nếu cần. |
| Conflict detection false positive (sheet edit cosmetic) | revisionId thay đổi → fall back per-cell diff, chỉ flag cell thật sự khác snapshot. |
| User reorder sheet trong khi extension đang chạy | Match theo title (không theo row index) → reorder không phá. Title đổi → flag skip. |
| Right-click trên YouTube playlist / shorts URL | documentUrlPatterns `youtube.com/watch*` chỉ match watch pages. Shorts (`youtube.com/shorts/*`) — bổ sung pattern nếu user cần. |
