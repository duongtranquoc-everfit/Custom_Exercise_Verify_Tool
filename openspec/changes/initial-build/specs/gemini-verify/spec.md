## ADDED Requirements

### Requirement: Tab 2 lock until Tab 1 done
The system SHALL keep Tab 2 disabled until `tab1.done = true`.

#### Scenario: Tab 1 not finished
- **WHEN** the user attempts to click the Tab 2 segment while `tab1.done = false`
- **THEN** the segment is disabled and a tooltip explains "Finish Tab 1 write-back first"

### Requirement: Open or focus Gemini Gem tab
The system SHALL accept a Gemini Gem URL (e.g., `https://gemini.google.com/gem/<id>`) from settings, and open or focus that tab when the verify job starts.

#### Scenario: First start
- **WHEN** the user clicks "Start Verify" with a configured Gem URL
- **THEN** the system opens a new tab with that URL, stores its tab ID, and waits for the page to load before sending the first row

#### Scenario: Tab already open
- **WHEN** the stored Gemini tab ID is still valid
- **THEN** the system focuses the existing tab and reuses it

### Requirement: Format input as 12-column markdown table
The system SHALL format each row as a single-data-row markdown table with exactly these columns in order: `title | video | Primary Modality | Primary Muscle Group 1 | Primary Muscle Group 2 | Primary Muscle Group 3 | Primary Movement Pattern 1 | Primary Movement Pattern 2 | Primary Movement Pattern 3 | Equipments | Category Type | Instructions`.

Empty cells SHALL render as `—`. Newlines in `Instructions` SHALL be replaced with `<br>` so the table stays single-row.

#### Scenario: Format a row
- **WHEN** the system prepares input for a row
- **THEN** the output is a 3-line markdown block: header row, separator row (`|---|...|---|`), and data row

### Requirement: Inject input into Gemini editor and send
The system SHALL inject the formatted markdown table into `.ql-editor.textarea` via `document.execCommand('insertText')`, then click `button.send-button`.

#### Scenario: Editor available
- **WHEN** `.ql-editor.textarea` exists and is focusable
- **THEN** the table text is inserted and the Send button is clicked

#### Scenario: Send button disabled
- **WHEN** `button.send-button` has `aria-disabled="true"` after insertion
- **THEN** the system polls every 500ms up to 10s; if still disabled, the row is marked `Failed` with reason "Send disabled"

### Requirement: Wait for Gemini response with idle detection
The system SHALL wait for a new `structured-content-container` to appear AND `button[aria-label="Stop response"]` to disappear before reading the response, with a configurable max wait (default 90 seconds for Thinking mode).

#### Scenario: Response completes normally
- **WHEN** a new `structured-content-container` appears AND the Stop button disappears
- **THEN** the system reads `.innerText` of the last container as the raw response

#### Scenario: Response timeout
- **WHEN** no new container appears within `maxWaitMs`
- **THEN** the row is marked for retry; after 2 retries, the row is marked `Failed` with reason "Response timeout"

#### Scenario: Idle without container
- **WHEN** the Stop button appears then disappears, but no new container is detected
- **THEN** the system waits an additional 5s grace period before triggering retry

### Requirement: Parse output markdown table
The system SHALL parse the response text as a markdown table and extract the 10 verify columns (`Primary Modality` through `Instructions`). The parser SHALL be lenient about extra columns (e.g., a `Changes Made` column at the end).

#### Scenario: Standard table response
- **WHEN** the response contains a markdown table whose header row includes the canonical 10 verify column names
- **THEN** the system extracts the data row matching the input title (case-insensitive) and maps cells to verify keys

#### Scenario: Table with extra columns
- **WHEN** the response table has additional columns (e.g., `Changes Made`)
- **THEN** the parser ignores unrecognized columns and still extracts the 10 verify values

#### Scenario: Parse fails
- **WHEN** no markdown table is found, or the title cell does not match
- **THEN** the row is marked for retry; after 2 retries, the row is marked `Failed` with the raw response stored for inspection

### Requirement: Normalize enum values
The system SHALL normalize parsed enum values (`Primary Modality`, `Primary Muscle Group 1/2/3`, `Primary Movement Pattern 1/2/3`, `Category Type`) by fuzzy-matching against the canonical lists.

#### Scenario: Exact match
- **WHEN** a parsed value exactly matches a canonical enum value
- **THEN** it is stored as-is and the row gets status `Verified`

#### Scenario: Fuzzy match
- **WHEN** a parsed value differs only by case, whitespace, or trailing punctuation
- **THEN** the system normalizes to the canonical value and stores it

#### Scenario: Unknown value
- **WHEN** a parsed value cannot be matched to any canonical enum within fuzzy threshold
- **THEN** the raw value is stored, the row status is `Verified`, and a "review" badge is shown next to that cell

### Requirement: Batch rotation
The system SHALL count rows processed in the current Gemini thread; when the count reaches `batchSize`, the system SHALL navigate the Gemini tab to the Gem URL again to start a fresh thread, then reset the counter.

#### Scenario: Reach batch limit
- **WHEN** `rowsInCurrentThread === batchSize` and there are more Pending rows
- **THEN** the system calls `chrome.tabs.update(geminiTabId, { url: gemUrl })`, waits 5 seconds for page load, resets `rowsInCurrentThread = 0`, and continues with the next row

#### Scenario: Configurable batch size
- **WHEN** the user moves the batch size slider in Settings (range 1-20)
- **THEN** the new batch size applies to subsequent rotations, not retroactively

### Requirement: Retry policy
The system SHALL retry a failed row up to 2 times with exponential backoff (5s, 15s) before marking it `Failed`. Retries reuse the current thread and do not consume a batch slot.

#### Scenario: First retry succeeds
- **WHEN** the first attempt fails (timeout / parse / send disabled) and the retry succeeds
- **THEN** the row is marked `Verified` and the failure log is cleared

#### Scenario: All retries fail
- **WHEN** the third attempt fails
- **THEN** the row is marked `Failed`, the reason is logged, and the runner moves to the next row

#### Scenario: Three rows fail consecutively
- **WHEN** three rows in a row are all marked `Failed`
- **THEN** the runner pauses the job and shows a toast "Job paused, please check Gemini tab"

### Requirement: Pause and resume
The system SHALL allow the user to pause and resume an in-flight verify job at any time without losing per-row results.

#### Scenario: User pauses
- **WHEN** the user clicks "Pause" mid-job
- **THEN** the runner finishes the current row, persists state, and stops; status becomes `paused`

#### Scenario: User resumes
- **WHEN** the user clicks "Resume" while status is `paused`
- **THEN** the runner picks up at the next `Pending` row using the current thread / counter

### Requirement: Refresh from sheet
The system SHALL provide a "Refresh from Sheet" button on Tab 2 that re-fetches the latest rows from the connected sheet and merges them with current state.

#### Scenario: User refreshes
- **WHEN** the user clicks "Refresh from Sheet"
- **THEN** the system fetches the latest sheet rows; for each title, it overwrites cells the user has not locally edited and preserves cells the user has edited; statuses for unchanged rows are preserved

### Requirement: Tab 2 write back enable condition
The system SHALL enable the Tab 2 "Write Back" button only when zero rows have status `Pending` or `Failed`, and `jobStatus = idle`.

#### Scenario: Job still running
- **WHEN** `jobStatus = running` or `paused`
- **THEN** "Write Back" is disabled with tooltip explaining the reason
