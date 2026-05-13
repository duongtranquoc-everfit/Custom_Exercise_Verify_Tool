## ADDED Requirements

### Requirement: Editable verify columns only
The system SHALL allow inline editing of exactly the 10 verify columns in Tab 2: `Primary Modality`, `Primary Muscle Group 1/2/3`, `Primary Movement Pattern 1/2/3`, `Equipments`, `Category Type`, `Instructions`. The `title` and `video` columns SHALL remain readonly.

#### Scenario: Edit allowed
- **WHEN** the user clicks a cell in any of the 10 verify columns
- **THEN** the cell becomes an editable input (Select for enum columns, Textarea for Instructions, TextInput for Equipments)

#### Scenario: Edit blocked
- **WHEN** the user clicks the `title` or `video` cell
- **THEN** the cell does not become editable; a tooltip explains "Readonly column"

### Requirement: Enum validation on Select columns
The system SHALL render enum-bound columns as Mantine `Select` with the canonical list as options. The `Modality` column requires a value (no empty); secondary muscle groups (2, 3) and secondary movement patterns (2, 3) allow empty.

The canonical enums are:
- Modality: `Strength, Mobility, Activation, Conditioning, Power, Cardio, Agility, Myofascial Release, Yoga`
- Muscle Group: `Biceps, Chest, Core, Forearms, Full Body, Glutes, Hamstrings, Hip & Groin, Lower Back, Lower Body, Lower Leg, Mid Back, Quads, Shoulders, Triceps, Upper Back & Neck, Upper Body`
- Movement Pattern: `Carry / Gait, Core Bracing, Core Flexion / Extension, Core Rotation, Locomotion, Lower Body Hinge, Lower Body Push, Upper Body Horizontal Pull, Upper Body Horizontal Push, Upper Body Vertical Pull, Upper Body Vertical Push`
- Category Type: `Strength, Bodyweight, Timed, Distance (Short), Distance (Long)`

#### Scenario: Pick from dropdown
- **WHEN** the user selects a value from a Select dropdown
- **THEN** the new value is stored in the row state and the cell rerenders with the new value

#### Scenario: Empty optional column
- **WHEN** the user clears `Primary Muscle Group 2` or `Primary Movement Pattern 2/3`
- **THEN** the cell is allowed to become empty

#### Scenario: Empty required column
- **WHEN** the user attempts to clear `Primary Modality`, `Primary Muscle Group 1`, or `Category Type`
- **THEN** the change is reverted and a toast warns "This column is required"

### Requirement: Free-text Instructions and Equipments
The system SHALL render `Instructions` as a multi-line Textarea and `Equipments` as a comma-tolerant TextInput. No enum validation is applied to these columns.

#### Scenario: Edit Instructions
- **WHEN** the user edits the Instructions textarea
- **THEN** newlines are preserved; the trimmed value is stored on blur

### Requirement: Edits do not auto-write
The system SHALL only persist edits to local state, never auto-pushing to the sheet. The user must explicitly click "Write Back" to commit changes.

#### Scenario: Edit and close
- **WHEN** the user edits a cell and closes the side panel without clicking Write Back
- **THEN** the edit is persisted to `chrome.storage.local`, the sheet is unchanged, and reopening shows the edit

### Requirement: Mark row dirty after edit
The system SHALL mark a row as locally modified after any cell edit, so write-back can detect which rows need updating.

#### Scenario: Edit one cell
- **WHEN** the user edits any verify cell on a row
- **THEN** the row gets an internal `dirty = true` flag (visible as a small dot indicator)

#### Scenario: Revert via Refresh
- **WHEN** the user clicks "Refresh from Sheet" and confirms overwrite of locally edited rows
- **THEN** dirty flags clear for refreshed rows
