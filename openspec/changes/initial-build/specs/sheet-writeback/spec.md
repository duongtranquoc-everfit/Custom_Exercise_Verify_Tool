## ADDED Requirements

### Requirement: Match rows by title
The system SHALL match local rows to sheet rows by exact, case-sensitive `title` value when performing write-back.

#### Scenario: Title found uniquely
- **WHEN** a local row's title matches exactly one row in the current sheet
- **THEN** the system targets that sheet row for update

#### Scenario: Title not found
- **WHEN** a local row's title is not present in the current sheet
- **THEN** the system skips that row, logs the skip, and reports it after write-back completes

#### Scenario: Title duplicated in sheet
- **WHEN** a local row's title appears in multiple sheet rows
- **THEN** the system skips the row with reason "ambiguous title" and reports it

### Requirement: Tab 1 writes only video column
The system SHALL, on Tab 1 write-back, update only the `video` column for rows with status `Filled`. Rows with status `Skipped` SHALL NOT be written.

#### Scenario: Filled rows committed
- **WHEN** the user clicks Tab 1 Write Back and conflict review (if any) is confirmed
- **THEN** the `video` cell is updated for each `Filled` row only

#### Scenario: Skipped rows untouched
- **WHEN** a row has status `Skipped`
- **THEN** its sheet cells remain unchanged

### Requirement: Tab 2 writes 10 verify columns
The system SHALL, on Tab 2 write-back, update all 10 verify columns for every row marked dirty (locally edited) AND every row with status `Verified` (Gemini-filled). Rows with status `Failed` SHALL NOT be written.

#### Scenario: Verified row committed
- **WHEN** the user clicks Tab 2 Write Back
- **THEN** the 10 verify cells are updated for each `Verified` (and dirty) row

#### Scenario: Failed row excluded
- **WHEN** a row has status `Failed`
- **THEN** its sheet cells remain unchanged and a toast lists how many rows were excluded

### Requirement: Conflict detection via revision and snapshot
Before writing, the system SHALL fetch the latest spreadsheet revisionId and re-read the rows. If the revisionId differs from the snapshot, the system SHALL perform a per-cell diff between the snapshot, current sheet values, and local values to detect conflicts.

A conflict is defined as: a target cell's current sheet value differs from the snapshot value AND the local new value also differs from the snapshot.

#### Scenario: No external changes
- **WHEN** the revisionId is unchanged from snapshot
- **THEN** the system proceeds directly to batch update without showing a conflict modal

#### Scenario: External change to non-target cell
- **WHEN** revisionId changed but the target cells (those being written) are unchanged from snapshot
- **THEN** the system proceeds with write-back and refreshes the snapshot

#### Scenario: Conflict on target cell
- **WHEN** revisionId changed AND at least one target cell differs from snapshot
- **THEN** a `ConflictReview` modal lists each conflict with `title`, `column`, `snapshot value`, `current sheet value`, and `proposed new value`; the user must confirm or cancel

### Requirement: Conflict review modal
The system SHALL show a `ConflictReview` modal that allows the user to confirm overwriting all conflicts, cancel write-back entirely, or skip individual conflicting rows.

#### Scenario: Confirm all
- **WHEN** the user clicks "Overwrite All" in the conflict modal
- **THEN** the system writes all proposed values, including conflicts

#### Scenario: Skip selected
- **WHEN** the user unchecks specific conflict rows and clicks "Apply"
- **THEN** the system writes only the unchecked-as-skip rows

#### Scenario: Cancel
- **WHEN** the user clicks "Cancel"
- **THEN** no write occurs and the side panel returns to the pre-write state

### Requirement: Batch update via Sheets API
The system SHALL use a single `spreadsheets.values.batchUpdate` call (or as few as needed under request size limits) to write all confirmed rows.

#### Scenario: All rows in one batch
- **WHEN** total cell updates fit within Sheets API request limits
- **THEN** a single batchUpdate call performs the write

#### Scenario: Large batch
- **WHEN** total cell updates exceed safe request size
- **THEN** the system splits into sequential batches and reports partial success on failure

### Requirement: Update snapshot after success
After a successful write-back, the system SHALL fetch the new revisionId and refresh the local snapshot with the values just written.

#### Scenario: Write-back success
- **WHEN** all batch updates succeed
- **THEN** the system fetches the new revisionId, replaces the snapshot, transitions written rows to status `Done`, and clears `dirty` flags

### Requirement: Write-back failure handling
If any batch update fails, the system SHALL keep partial successes and report which rows failed.

#### Scenario: Partial failure
- **WHEN** a batchUpdate call returns a non-2xx response after some batches succeeded
- **THEN** rows from successful batches transition to `Done`; failed batches' rows remain `Filled` / `Verified`; an error toast lists the failed titles
