import { Badge, Button, Checkbox, Group, Modal, ScrollArea, Stack, Table, Text } from "@mantine/core";
import { useMemo, useState } from "react";
import { conflictKey, type Conflict } from "../../services/writeback.ts";

type Props = {
  opened: boolean;
  conflicts: Conflict[];
  skipped: Array<{ rowTitle: string; reason: string }>;
  onCancel: () => void;
  onApply: (conflictsToSkip: Set<string>) => void;
  loading?: boolean;
};

export function ConflictModal({ opened, conflicts, skipped, onCancel, onApply, loading }: Props) {
  const [skip, setSkip] = useState<Set<string>>(new Set());

  const allKeys = useMemo(() => conflicts.map(conflictKey), [conflicts]);
  const allSkipped = skip.size === allKeys.length && allKeys.length > 0;

  return (
    <Modal opened={opened} onClose={onCancel} title="Review changes before write-back" size="lg" centered>
      <Stack gap="sm">
        {conflicts.length > 0 && (
          <>
            <Text size="sm">
              The sheet has been edited externally. {conflicts.length} cell{conflicts.length === 1 ? "" : "s"} drifted from your snapshot.
              Uncheck rows you want to skip; checked rows will be overwritten.
            </Text>
            <Group justify="flex-end" gap="xs">
              <Button
                size="xs"
                variant="subtle"
                onClick={() => setSkip(allSkipped ? new Set() : new Set(allKeys))}
              >
                {allSkipped ? "Overwrite all" : "Skip all"}
              </Button>
            </Group>
            <ScrollArea h={300}>
              <Table withRowBorders striped highlightOnHover>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th w={32}></Table.Th>
                    <Table.Th>Row</Table.Th>
                    <Table.Th>Column</Table.Th>
                    <Table.Th>Snapshot</Table.Th>
                    <Table.Th>Current sheet</Table.Th>
                    <Table.Th>Proposed</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {conflicts.map((c) => {
                    const key = conflictKey(c);
                    const willSkip = skip.has(key);
                    return (
                      <Table.Tr key={key}>
                        <Table.Td>
                          <Checkbox
                            checked={!willSkip}
                            onChange={(e) => {
                              setSkip((prev) => {
                                const next = new Set(prev);
                                if (e.currentTarget.checked) next.delete(key);
                                else next.add(key);
                                return next;
                              });
                            }}
                          />
                        </Table.Td>
                        <Table.Td>
                          <Text size="xs" lineClamp={1}>
                            {c.rowTitle}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          <Badge size="xs" variant="light">
                            {c.column}
                          </Badge>
                        </Table.Td>
                        <Table.Td>
                          <Text size="xs" c="dimmed" lineClamp={2}>
                            {c.snapshotValue || "—"}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          <Text size="xs" c="orange" lineClamp={2}>
                            {c.currentSheetValue || "—"}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          <Text size="xs" c="blue" lineClamp={2}>
                            {c.proposedValue || "—"}
                          </Text>
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            </ScrollArea>
          </>
        )}
        {skipped.length > 0 && (
          <Stack gap={4}>
            <Text size="xs" fw={500}>
              {skipped.length} row{skipped.length === 1 ? "" : "s"} will be skipped:
            </Text>
            <ScrollArea h={80}>
              <Stack gap={2}>
                {skipped.map((s, i) => (
                  <Text key={`${s.rowTitle}-${i}`} size="xs" c="dimmed">
                    • {s.rowTitle} — {s.reason}
                  </Text>
                ))}
              </Stack>
            </ScrollArea>
          </Stack>
        )}
        <Group justify="flex-end" gap="xs">
          <Button variant="subtle" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button loading={loading} onClick={() => onApply(skip)}>
            {conflicts.length === 0 ? "Apply" : `Write ${conflicts.length - skip.size} conflict(s) + safe rows`}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
