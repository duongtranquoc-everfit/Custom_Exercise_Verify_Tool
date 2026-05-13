import { Button, Group, Select, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { ALL_INPUT_COLUMNS, type ColumnMap, type InputColumn } from "../../shared/types.ts";

const REQUIRED: InputColumn[] = ["title", "video"];

type Props = {
  headers: string[];
  initialMap: ColumnMap;
  onConfirm: (map: ColumnMap) => void;
  onCancel: () => void;
  loading?: boolean;
};

export function ColumnMapper({ headers, initialMap, onConfirm, onCancel, loading }: Props) {
  const [map, setMap] = useState<ColumnMap>(initialMap);
  const headerOptions = headers.map((h, i) => ({ value: String(i), label: `${h || `(empty)`} (col ${i + 1})` }));
  const missingRequired = REQUIRED.filter((c) => map[c] == null);
  const mappedCount = Object.values(map).filter((v) => typeof v === "number").length;

  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text size="sm" fw={500}>
          Map columns
        </Text>
        <Text size="xs" c="dimmed">
          {mappedCount} / {ALL_INPUT_COLUMNS.length} mapped
        </Text>
      </Group>
      <Stack gap={6} mah={320} style={{ overflowY: "auto" }}>
        {ALL_INPUT_COLUMNS.map((col) => (
          <Group key={col} gap="xs" wrap="nowrap" align="center">
            <Text size="xs" w={170} style={{ flexShrink: 0 }}>
              {col}
              {REQUIRED.includes(col) && (
                <Text component="span" c="red" ml={4}>
                  *
                </Text>
              )}
            </Text>
            <Select
              size="xs"
              placeholder="—"
              data={headerOptions}
              value={map[col] != null ? String(map[col]) : null}
              onChange={(v) => {
                setMap((prev) => {
                  const next = { ...prev };
                  if (v == null) delete next[col];
                  else next[col] = parseInt(v, 10);
                  return next;
                });
              }}
              clearable
              searchable
              style={{ flex: 1 }}
            />
          </Group>
        ))}
      </Stack>
      <Group justify="flex-end" gap="xs">
        <Button size="xs" variant="subtle" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          size="xs"
          loading={loading}
          disabled={missingRequired.length > 0}
          onClick={() => onConfirm(map)}
        >
          {missingRequired.length > 0
            ? `Missing: ${missingRequired.join(", ")}`
            : "Load Data"}
        </Button>
      </Group>
    </Stack>
  );
}
