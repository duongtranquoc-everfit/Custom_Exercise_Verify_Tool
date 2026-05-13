## ADDED Requirements

### Requirement: Persist all runtime state
The system SHALL persist a single state object to `chrome.storage.local` under the key `cet:state`, containing sheet config, all rows with status, Tab 1 selection, and Tab 2 job state.

The state shape:
```ts
{
  sheetConfig: { spreadsheetId, tabName, columnMap, revisionId } | null,
  rows: ExerciseRow[],
  tab1: { selectedRowIdx: number | null, done: boolean },
  tab2: {
    jobStatus: "idle" | "running" | "paused",
    geminiTabId: number | null,
    gemUrl: string,
    batchSize: number,
    rowsInCurrentThread: number,
    currentRowIdx: number | null,
    failures: Record<number, { count: number, lastError: string }>,
    done: boolean
  }
}
```

#### Scenario: Mutation triggers persist
- **WHEN** any state mutation occurs in the Zustand store
- **THEN** the change is written to `chrome.storage.local` with at most 1 write per second (throttled)

#### Scenario: Side panel hydration
- **WHEN** the side panel mounts
- **THEN** the store hydrates from `chrome.storage.local` before rendering the main UI

### Requirement: Resume from running on restart
The system SHALL detect a previously-running Tab 2 job on startup and force its status to `paused` so the user can manually resume.

#### Scenario: Browser restart mid-job
- **WHEN** the extension restarts (`chrome.runtime.onStartup` or `onInstalled`) and the persisted `tab2.jobStatus = "running"`
- **THEN** the system sets `tab2.jobStatus = "paused"` and shows a banner "Job was running before close — click Resume"

#### Scenario: User resumes
- **WHEN** the user clicks Resume after restart
- **THEN** the runner picks up at `currentRowIdx` (or next Pending if `null`) using the persisted `rowsInCurrentThread` counter

### Requirement: Stale Gemini tab detection
On resume, the system SHALL verify the persisted `geminiTabId` still exists; if not, it opens a new Gemini tab using the saved `gemUrl`.

#### Scenario: Tab still alive
- **WHEN** `geminiTabId` returns a valid tab via `chrome.tabs.get`
- **THEN** the runner reuses that tab

#### Scenario: Tab closed
- **WHEN** `geminiTabId` returns an error or `undefined`
- **THEN** the runner opens a new tab with `gemUrl` and updates the persisted ID

### Requirement: Storage size bounds
The system SHALL only store compact representations: row data with values for the 12 known columns, status, and dirty flag. Raw Gemini responses SHALL NOT be persisted beyond the lifetime of a single retry attempt.

#### Scenario: Successful parse
- **WHEN** a Gemini response is parsed successfully
- **THEN** only the parsed verify values are stored; raw text is discarded

#### Scenario: Parse failure
- **WHEN** parsing fails on the final retry, leading to status `Failed`
- **THEN** the raw response is stored on the row's `failureReason` field, truncated to 5000 characters

### Requirement: Reset all
The system SHALL provide a "Reset all" action in Settings that clears `chrome.storage.local` for this extension.

#### Scenario: User confirms reset
- **WHEN** the user clicks "Reset all" and confirms via modal
- **THEN** the system calls `chrome.storage.local.clear`, reloads the side panel, and returns to the initial empty state
