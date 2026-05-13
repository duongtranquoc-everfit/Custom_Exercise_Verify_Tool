## Why

Workflow chuẩn hoá custom exercise của Everfit hiện đang thủ công 2 bước:
1. Tìm video YouTube cho từng exercise rồi paste link vào Google Sheet.
2. Mở từng row, paste vào Gemini Gem để verify Modality / Muscle Group / Movement Pattern / Category Type / Instructions, rồi paste output ngược về sheet.

Với 100-200 rows mỗi đợt, copy-paste thủ công tốn vài giờ và dễ lỗi. Cần một Chrome Extension hợp nhất 2 bước này, thừa hưởng pattern đã proven từ Food Image Pipeline (right-click capture + Sheet write-back) và MacroSnap Crawler (Gemini DOM automation).

## What Changes

- **New project**: Chrome Extension Manifest V3 tên `custom-exercise-tool`. Bun + React + Mantine + Side Panel UI. 2 tab segments: `Video Fill` và `Gemini Verify`.
- **New: Google OAuth** qua `chrome.identity` cho Sheets API v4 scope (read + write).
- **New: Sheet integration** — connect URL, chọn tab, auto-detect / manual map columns (`title`, `video`, 10 cột verify), fetch rows, snapshot revisionId.
- **New: Tab 1 — Video Fill**:
  - Side panel table show rows + status (Pending / Filled / Skipped).
  - Active row highlight; click row hoặc auto-advance.
  - Mỗi row có nút Copy Title.
  - Context menu "Use this video for selected row" đăng ký trên `youtube.com/watch*` — right-click bất kỳ đâu trên trang watch → lấy URL của tab → fill vào active row → auto-advance sang Pending tiếp theo.
  - Silent overwrite (đè link cũ).
  - Toast lỗi nếu chưa select row.
  - Step 2 batch write back cột `video` về sheet, conflict-aware.
- **New: Tab 2 — Gemini Verify**:
  - Locked cho đến khi Tab 1 Write Back thành công.
  - Auto-load data từ Tab 1 state, có nút Refresh from Sheet.
  - Settings: slider `Batch size` (1-20, default 5) = số rows mỗi Gemini thread trước khi rotate; input Gem URL.
  - Mỗi row format input thành markdown table 12 cột (title, video, 10 verify columns), inject vào `.ql-editor.textarea`, click `button.send-button`, wait response (count `structured-content-container` + Stop button vanish + idle timeout), parse markdown table output, fill 10 cột verify (Modality → Instructions) vào row state. Title + video readonly.
  - Auto-advance, retry 2 lần parse fail / response timeout, mark `Failed` nếu vẫn fail.
  - Pause / Resume buttons.
  - Inline edit 10 cột verify trước khi write back.
  - Step 2 batch write back, conflict-aware, match theo `title`.
- **New: Pipeline state** — chrome.storage.local persist sheet config + rows + per-row status + selected row + Tab 2 thread URL + currentBatchCount + last revisionId. Resume sau crash / browser close.
- **New: Status state machine** — Tab 1: `Pending → Filled / Skipped → (write) → Done`. Tab 2: `Pending → Verified / Failed → (write) → Done`. Status không write về sheet.
- **New: Conflict detection** — snapshot rows tại load + revisionId; trước khi write back fetch lại, so sánh: title không tìm thấy → skip + log; cell đích đổi giá trị → confirm dialog liệt kê rows sẽ overwrite.

## Capabilities

### New Capabilities

- `google-auth`: OAuth2 qua `chrome.identity` cho Sheets API scope read + write. Token cache + auto-refresh.
- `sheet-connection`: Parse Sheet URL → spreadsheetId, list tabs, fetch headers, auto-detect / manual map columns, fetch rows + revisionId, save config.
- `video-fill`: Tab 1 — context menu trên YouTube watch pages, capture tab URL, fill active row, auto-advance, copy title, skip row.
- `gemini-verify`: Tab 2 — open Gem tab, format input table, inject text, click send, wait response, parse output table, batch rotation, retry, pause / resume.
- `inline-edit`: Editable 10 verify columns trong Tab 2 table, validation theo enum lists.
- `sheet-writeback`: Batch write back cột thay đổi, match theo title, conflict detect dùng revisionId snapshot.
- `pipeline-state`: chrome.storage.local persist config + rows + status + Gemini job state. Resume on reopen.
- `side-panel-ui`: Side Panel với 2 tab segments, lock Tab 2 cho đến Tab 1 done, progress bar, toasts, settings drawer.

## Impact

- **New OAuth Client ID** — tạo mới trong GCP project (không reuse Food Image Pipeline để cô lập scope).
- **Permissions**: `identity`, `contextMenus`, `activeTab`, `storage`, `unlimitedStorage`, `sidePanel`, `scripting`, `tabs`. Host: `https://sheets.googleapis.com/*`, `https://www.youtube.com/*`, `https://gemini.google.com/*`.
- **Dependencies**: `@mantine/core`, `@mantine/hooks`, `@mantine/notifications`, `react`, `react-dom`, `zustand` (state), `xlsx` (optional fallback CSV import). No background-removal lib.
- **Scope**: 100-200 rows / phiên. Không build local CSV / XLSX import (dùng Sheet làm nguồn duy nhất).
- **Non-goals**: Không hỗ trợ Gemini API; không xử lý song song; không suggest video tự động; không edit title trong extension.
