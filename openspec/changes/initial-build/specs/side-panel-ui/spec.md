## ADDED Requirements

### Requirement: Side Panel as primary UI
The system SHALL use Chrome Side Panel (manifest `side_panel` + `chrome.sidePanel.setPanelBehavior`) as the only UI surface. No popup window, no options page replacement.

#### Scenario: Open extension
- **WHEN** the user clicks the extension icon
- **THEN** the side panel opens (or toggles) with the current state hydrated

### Requirement: Two tabs with lock state
The system SHALL render two top-level Mantine `Tabs` segments: `Video Fill` (Tab 1) and `Gemini Verify` (Tab 2). Tab 2 SHALL be disabled until `tab1.done = true`.

#### Scenario: Default selection
- **WHEN** the side panel mounts and `tab1.done = false`
- **THEN** Tab 1 is active and Tab 2 segment is visibly disabled (greyed) with a lock icon

#### Scenario: Tab 1 finished
- **WHEN** Tab 1 write-back has succeeded
- **THEN** Tab 2 becomes enabled, the lock icon is removed, and the segment is clickable

### Requirement: Sheet connection panel
The system SHALL show a Sheet connection panel above the row table containing: URL input, Connect button, sheet title display, tab dropdown, column mapping summary, and a Disconnect / Reload button.

#### Scenario: No sheet connected
- **WHEN** `sheetConfig = null`
- **THEN** the panel shows only the URL input and Connect button; the row table area shows an empty state "Connect a sheet to start"

#### Scenario: Sheet connected
- **WHEN** `sheetConfig` is set
- **THEN** the panel shows the sheet title, selected tab, mapping summary "12 / 12 columns mapped", and Disconnect / Reload actions

### Requirement: Row table
The system SHALL render rows as a virtualized table to handle up to 200 rows smoothly. Columns visible: row index, title (truncated), video (truncated), status badge, copy-title button. The Tab 2 view additionally shows the 10 verify columns.

#### Scenario: Active row highlight
- **WHEN** a row is the active row
- **THEN** that row has a distinct background color (e.g., Mantine `blue.0`)

#### Scenario: Status badges
- **WHEN** a row has a non-Pending status
- **THEN** a colored badge displays the status (`Pending` grey, `Filled` blue, `Skipped` orange, `Verified` green, `Failed` red, `Done` green-outline)

### Requirement: Toolbar and progress
The system SHALL show a sticky toolbar at the bottom containing: progress text `X / Y · ETA Zm` for Tab 2, a `Skip Row` button (Tab 1 only), and a `Write Back` button (both tabs). Tab 2 additionally shows `Start / Pause / Resume`.

#### Scenario: Tab 2 running
- **WHEN** `tab2.jobStatus = "running"`
- **THEN** the toolbar shows a Pause button and live progress; Start is hidden; Write Back is disabled

#### Scenario: Tab 2 idle with all rows ready
- **WHEN** `tab2.jobStatus = "idle"` and zero rows are Pending or Failed
- **THEN** Write Back is enabled

### Requirement: Toast notifications
The system SHALL use Mantine `notifications` for all transient feedback: success (green), error (red), info (blue), warn (yellow).

#### Scenario: API error
- **WHEN** any Sheets API call fails
- **THEN** an error toast displays the failure reason

#### Scenario: Action confirm
- **WHEN** an action like "Title copied" or "Write back complete" succeeds
- **THEN** a success toast confirms briefly (3s)

### Requirement: Settings drawer
The system SHALL provide a Settings drawer (gear icon top-right) containing: Gem URL input, batch size slider (1-20), max wait ms input (default 90000), Sign out button, and Reset all button.

#### Scenario: Open settings
- **WHEN** the user clicks the gear icon
- **THEN** the drawer slides in from the right with current settings populated

#### Scenario: Save settings
- **WHEN** the user changes any setting and clicks outside the drawer or presses save
- **THEN** the new value persists and applies to subsequent operations

### Requirement: Empty and loading states
The system SHALL show explicit empty states (no sheet connected, no rows, all done) and skeleton loaders during fetch.

#### Scenario: Loading rows
- **WHEN** the system is fetching sheet rows after Connect
- **THEN** the row table area shows a skeleton placeholder

#### Scenario: All Tab 1 done
- **WHEN** all rows are Filled / Skipped and Tab 1 is not yet written back
- **THEN** a banner above the toolbar reads "All rows ready, click Write Back"
