## ADDED Requirements

### Requirement: Connect to Google Sheet by URL
The system SHALL accept a Google Sheet URL, extract the spreadsheet ID, and validate access via the Sheets API.

#### Scenario: Valid sheet URL
- **WHEN** the user enters a valid Google Sheet URL and clicks "Connect"
- **THEN** the system extracts the spreadsheet ID, fetches sheet metadata (title, tabs, current revisionId), and persists this configuration

#### Scenario: Invalid or inaccessible URL
- **WHEN** the user enters a malformed URL or a sheet they cannot access
- **THEN** the system shows an error toast explaining the failure (parsing error vs permission error) and does not save config

### Requirement: Tab selection
The system SHALL display all tabs in the connected spreadsheet and allow the user to pick one.

#### Scenario: Multiple tabs
- **WHEN** the connected spreadsheet has more than one tab
- **THEN** a dropdown is shown listing all tab names; the first tab is the default selection

#### Scenario: Single tab
- **WHEN** the spreadsheet has exactly one tab
- **THEN** the tab is auto-selected and the dropdown is hidden

### Requirement: Auto-detect column mapping
The system SHALL read the header row of the selected tab and auto-detect the canonical columns by case-insensitive fuzzy match.

The canonical columns are: `title`, `video`, `Primary Modality`, `Primary Muscle Group 1`, `Primary Muscle Group 2`, `Primary Muscle Group 3`, `Primary Movement Pattern 1`, `Primary Movement Pattern 2`, `Primary Movement Pattern 3`, `Equipments`, `Category Type`, `Instructions`.

#### Scenario: All columns auto-detected
- **WHEN** every canonical column matches a header within fuzzy threshold (e.g., `Levenshtein <= 2` or substring match)
- **THEN** the system shows a mapping summary "12 / 12 columns mapped" and proceeds to load data

#### Scenario: Some columns ambiguous
- **WHEN** one or more columns cannot be auto-detected
- **THEN** the system shows a manual mapping form with a dropdown per missing column; the user must resolve all required columns before "Load Data" is enabled

### Requirement: Required vs optional columns
The system SHALL treat `title` as required for all operations, `video` as required for Tab 1 write-back, and the 10 verify columns as required for Tab 2 write-back.

#### Scenario: Missing required column on Tab 1
- **WHEN** the sheet has no `title` or no `video` column header
- **THEN** the system blocks "Load Data" and shows "Missing required columns: title, video"

### Requirement: Fetch row data + revision snapshot
The system SHALL fetch all data rows from the selected tab and store them along with the spreadsheet `revisionId` snapshot.

#### Scenario: Data loaded
- **WHEN** the user confirms column mapping and clicks "Load Data"
- **THEN** the system fetches all rows (header excluded), trims trailing empty rows, stores them in state with status `Pending`, and records `revisionId` for later conflict detection

#### Scenario: Empty sheet
- **WHEN** the selected tab has only a header row
- **THEN** the system shows "No data rows found" and does not advance to Tab 1 active state

### Requirement: Persist sheet configuration
The system SHALL save the spreadsheet ID, tab name, column mapping, and revisionId to `chrome.storage.local`.

#### Scenario: Reopen extension
- **WHEN** the user reopens the side panel after closing
- **THEN** the system restores the last sheet config and offers a "Reload Data" or "Disconnect" action without re-prompting for the URL
