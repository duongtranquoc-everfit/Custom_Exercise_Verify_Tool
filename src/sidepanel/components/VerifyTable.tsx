import { Badge, Card, Checkbox, Group, ScrollArea, Select, Stack, Table, Text, Textarea, TextInput, Tooltip } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { useState } from "react";
import { useStore } from "../../shared/store.ts";
import {
  CATEGORY_TYPE_VALUES,
  MODALITY_VALUES,
  MOVEMENT_PATTERN_VALUES,
  MUSCLE_GROUP_VALUES,
  type RowStatus,
  type VerifyColumn,
} from "../../shared/types.ts";

const STATUS_COLOR: Record<RowStatus, string> = {
  Pending: "gray",
  Filled: "blue",
  Skipped: "orange",
  Verified: "green",
  Failed: "red",
  Done: "teal",
};

const ENUM_OPTIONS: Partial<Record<VerifyColumn, ReadonlyArray<string>>> = {
  "Primary Modality": MODALITY_VALUES,
  "Primary Muscle Group 1": MUSCLE_GROUP_VALUES,
  "Primary Muscle Group 2": MUSCLE_GROUP_VALUES,
  "Primary Muscle Group 3": MUSCLE_GROUP_VALUES,
  "Primary Movement Pattern 1": MOVEMENT_PATTERN_VALUES,
  "Primary Movement Pattern 2": MOVEMENT_PATTERN_VALUES,
  "Primary Movement Pattern 3": MOVEMENT_PATTERN_VALUES,
  "Category Type": CATEGORY_TYPE_VALUES,
};

const REQUIRED_VERIFY: VerifyColumn[] = ["Primary Modality", "Primary Muscle Group 1", "Category Type"];

const COLUMN_DISPLAY: Array<{ col: VerifyColumn; short: string }> = [
  { col: "Primary Modality", short: "Modality" },
  { col: "Primary Muscle Group 1", short: "MG1" },
  { col: "Primary Muscle Group 2", short: "MG2" },
  { col: "Primary Muscle Group 3", short: "MG3" },
  { col: "Primary Movement Pattern 1", short: "MP1" },
  { col: "Primary Movement Pattern 2", short: "MP2" },
  { col: "Primary Movement Pattern 3", short: "MP3" },
  { col: "Equipments", short: "Equip." },
  { col: "Category Type", short: "Cat." },
  { col: "Instructions", short: "Instr." },
];

export function VerifyTable() {
  const rows = useStore((s) => s.rows);
  const editVerifyCell = useStore((s) => s.editVerifyCell);
  const toggleSelected = useStore((s) => s.toggleRowSelected);
  const [editing, setEditing] = useState<{ rowIdx: number; col: VerifyColumn } | null>(null);

  if (rows.length === 0) {
    return (
      <Card withBorder padding="md" radius="md">
        <Text size="sm" c="dimmed" ta="center">
          No rows.
        </Text>
      </Card>
    );
  }

  return (
    <Card withBorder padding={0} radius="md">
      <ScrollArea h={420} type="auto">
        <Table withRowBorders highlightOnHover stickyHeader>
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={32}></Table.Th>
              <Table.Th w={32}>#</Table.Th>
              <Table.Th w={170}>Title</Table.Th>
              <Table.Th w={80}>Status</Table.Th>
              {COLUMN_DISPLAY.map((c) => (
                <Table.Th key={c.col} w={100}>
                  <Tooltip label={c.col}>
                    <Text size="xs">{c.short}</Text>
                  </Tooltip>
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((row, idx) => (
              <Table.Tr
                key={`${row.title}-${idx}`}
                bg={row.selected === false ? "var(--mantine-color-gray-0)" : undefined}
              >
                <Table.Td>
                  <Checkbox
                    size="xs"
                    checked={row.selected !== false}
                    onChange={() => toggleSelected(idx)}
                  />
                </Table.Td>
                <Table.Td>
                  <Text size="xs" c="dimmed">
                    {idx + 1}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <Tooltip label={row.title} disabled={row.title.length < 30}>
                    <Text size="xs" lineClamp={1}>
                      {row.title}
                    </Text>
                  </Tooltip>
                </Table.Td>
                <Table.Td>
                  <Group gap={4}>
                    <Badge size="xs" color={STATUS_COLOR[row.status]} variant="light">
                      {row.status}
                    </Badge>
                    {row.needsReview && (
                      <Tooltip label="Some values need manual review">
                        <IconAlertTriangle size={12} color="orange" />
                      </Tooltip>
                    )}
                  </Group>
                </Table.Td>
                {COLUMN_DISPLAY.map(({ col }) => {
                  const value = row.values[col] ?? "";
                  const isEditing = editing?.rowIdx === idx && editing.col === col;
                  return (
                    <Table.Td
                      key={col}
                      onClick={() => setEditing({ rowIdx: idx, col })}
                      style={{ cursor: "pointer", verticalAlign: "top" }}
                    >
                      {isEditing ? (
                        <CellEditor
                          col={col}
                          value={value}
                          required={REQUIRED_VERIFY.includes(col)}
                          onSave={(v) => {
                            editVerifyCell(idx, col, v);
                            setEditing(null);
                          }}
                          onCancel={() => setEditing(null)}
                        />
                      ) : (
                        <Tooltip label={value} disabled={value.length < 24} multiline maw={300}>
                          <Text size="xs" lineClamp={2}>
                            {value || <span style={{ color: "var(--mantine-color-dimmed)" }}>—</span>}
                          </Text>
                        </Tooltip>
                      )}
                    </Table.Td>
                  );
                })}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </ScrollArea>
      <Stack gap={2} px="sm" py={6}>
        <Text size="xs" c="dimmed">
          Tick rows to include in next run. Click any verify cell to edit. Title / video readonly.
        </Text>
      </Stack>
    </Card>
  );
}

function CellEditor({
  col,
  value,
  required,
  onSave,
  onCancel,
}: {
  col: VerifyColumn;
  value: string;
  required: boolean;
  onSave: (v: string) => void;
  onCancel: () => void;
}) {
  const enumList = ENUM_OPTIONS[col];
  const [draft, setDraft] = useState(value);

  if (enumList) {
    return (
      <Select
        size="xs"
        data={enumList as unknown as string[]}
        value={draft || null}
        onChange={(v) => {
          if (v == null && required) {
            onCancel();
            return;
          }
          onSave(v ?? "");
        }}
        searchable
        clearable={!required}
        autoFocus
        onBlur={onCancel}
      />
    );
  }
  if (col === "Instructions") {
    return (
      <Textarea
        size="xs"
        autosize
        minRows={2}
        maxRows={6}
        value={draft}
        onChange={(e) => setDraft(e.currentTarget.value)}
        onBlur={() => onSave(draft.trim())}
        autoFocus
      />
    );
  }
  return (
    <TextInput
      size="xs"
      value={draft}
      onChange={(e) => setDraft(e.currentTarget.value)}
      onBlur={() => onSave(draft.trim())}
      onKeyDown={(e) => {
        if (e.key === "Enter") onSave(draft.trim());
        if (e.key === "Escape") onCancel();
      }}
      autoFocus
    />
  );
}
