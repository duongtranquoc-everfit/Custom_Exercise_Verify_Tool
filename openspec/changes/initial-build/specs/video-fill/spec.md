## ADDED Requirements

### Requirement: Context menu on YouTube watch pages
The system SHALL register a context menu item titled "Use this video for selected row" that appears only when right-clicking on a YouTube watch page.

#### Scenario: Right-click on watch page
- **WHEN** the user right-clicks anywhere on a `youtube.com/watch*` page
- **THEN** the context menu shows "Use this video for selected row" as an option

#### Scenario: Right-click on non-watch page
- **WHEN** the user right-clicks on `youtube.com` home, search results, or shorts pages
- **THEN** the menu item is not shown (filtered by `documentUrlPatterns`)

### Requirement: Capture currently-playing video URL
The system SHALL read the active tab's URL on context menu click and normalize it to canonical `https://www.youtube.com/watch?v=<id>` form.

#### Scenario: Standard watch URL
- **WHEN** the active tab URL is `https://www.youtube.com/watch?v=ABC123&list=...&t=10s`
- **THEN** the captured URL is `https://www.youtube.com/watch?v=ABC123`

#### Scenario: URL missing video id
- **WHEN** the active tab URL has no `v=` parameter (edge case)
- **THEN** the system shows a toast "Could not extract video ID" and does not modify any row

### Requirement: Active row selection
The system SHALL display rows in a table with one row marked as the active row. The active row is highlighted visually.

#### Scenario: Auto-select first Pending on load
- **WHEN** sheet data is freshly loaded
- **THEN** the first row with status `Pending` is set as active

#### Scenario: Manual row click
- **WHEN** the user clicks any row in the table
- **THEN** that row becomes the active row, regardless of its current status

### Requirement: Fill video URL into active row
The system SHALL fill the captured YouTube URL into the active row's `video` field, silently overwriting any existing value, and set status to `Filled`.

#### Scenario: Fill empty video cell
- **WHEN** the active row has empty `video` and a URL is captured
- **THEN** the cell is updated to the captured URL and status changes to `Filled`

#### Scenario: Overwrite existing video
- **WHEN** the active row already has a video URL and a new URL is captured
- **THEN** the system overwrites silently (no confirm) and status remains/becomes `Filled`

#### Scenario: No active row
- **WHEN** no row is currently selected (e.g., user deselected or started fresh) and a URL is captured
- **THEN** the system shows an error toast "Please select a row first" and does not modify any row

### Requirement: Auto-advance after fill or skip
The system SHALL advance the active row to the next `Pending` row (top-down by index) after a successful fill or skip.

#### Scenario: Next Pending exists
- **WHEN** a row's status changes to `Filled` or `Skipped`
- **THEN** the next row with status `Pending` becomes active

#### Scenario: No more Pending rows
- **WHEN** all rows have status `Filled` or `Skipped`
- **THEN** active row becomes `null` and the side panel shows "All rows ready, click Write Back"

### Requirement: Copy title button per row
The system SHALL show a Copy icon button on each row that copies that row's `title` to the clipboard.

#### Scenario: Click copy
- **WHEN** the user clicks the Copy icon on any row
- **THEN** the row's title is written to the clipboard via `navigator.clipboard.writeText` and a toast confirms "Title copied"

### Requirement: Skip row
The system SHALL provide a "Skip Row" action that marks the active row as `Skipped` without modifying its `video` value.

#### Scenario: User skips
- **WHEN** the active row has no good video available and the user clicks "Skip Row"
- **THEN** status becomes `Skipped`, video field is unchanged, and active advances to next Pending

### Requirement: Write back enable condition
The system SHALL enable the "Write Back" button only when zero rows have status `Pending`.

#### Scenario: Some rows still Pending
- **WHEN** at least one row has status `Pending`
- **THEN** "Write Back" is disabled with tooltip "Complete all rows first"

#### Scenario: All rows resolved
- **WHEN** every row has status `Filled` or `Skipped`
- **THEN** "Write Back" becomes enabled

### Requirement: Tab 1 write back unlocks Tab 2
The system SHALL set `tab1.done = true` only after a successful Tab 1 write-back, which unlocks Tab 2.

#### Scenario: Successful write back
- **WHEN** Tab 1 write-back completes successfully (no unresolved conflicts)
- **THEN** `tab1.done = true`, all `Filled` rows transition to `Done`, and Tab 2 becomes selectable
