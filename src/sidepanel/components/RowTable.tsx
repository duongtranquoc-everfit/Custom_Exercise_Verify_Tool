import { ActionIcon, Anchor, Badge, Card, Group, ScrollArea, Table, Text, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconCopy, IconExternalLink } from "@tabler/icons-react";
import { useStore } from "../../shared/store.ts";
import type { RowStatus } from "../../shared/types.ts";

const STATUS_COLOR: Record<RowStatus, string> = {
  Pending: "gray",
  Filled: "blue",
  Skipped: "orange",
  Verified: "green",
  Failed: "red",
  Done: "teal",
};

export function RowTable() {
  const rows = useStore((s) => s.rows);
  const selectedIdx = useStore((s) => s.tab1.selectedRowIdx);
  const setActive = useStore((s) => s.setActiveRow);

  if (rows.length === 0) {
    return (
      <Card withBorder padding="md" radius="md">
        <Text size="sm" c="dimmed" ta="center">
          Connect a sheet to load rows.
        </Text>
      </Card>
    );
  }

  return (
    <Card withBorder padding={0} radius="md">
      <ScrollArea h={420}>
        <Table stickyHeader striped highlightOnHover withRowBorders>
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={36}>#</Table.Th>
              <Table.Th>Title</Table.Th>
              <Table.Th>Video</Table.Th>
              <Table.Th w={90}>Status</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((row, idx) => (
              <Table.Tr
                key={`${row.title}-${idx}`}
                bg={selectedIdx === idx ? "var(--mantine-color-blue-0)" : undefined}
                style={{ cursor: "pointer" }}
                onClick={() => setActive(idx)}
              >
                <Table.Td>
                  <Text size="xs" c="dimmed">
                    {idx + 1}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <Group gap={4} wrap="nowrap" align="center">
                    <Tooltip label={row.title} disabled={row.title.length < 30}>
                      <Text size="xs" lineClamp={1} style={{ flex: 1, minWidth: 0 }}>
                        {row.title}
                      </Text>
                    </Tooltip>
                    <CopyIcon text={row.title} label="Copy title" />
                  </Group>
                </Table.Td>
                <Table.Td>
                  {row.video ? (
                    <Group gap={4} wrap="nowrap" align="center">
                      <Anchor
                        href={row.video}
                        target="_blank"
                        rel="noreferrer"
                        size="xs"
                        c="blue"
                        lineClamp={1}
                        onClick={(e) => e.stopPropagation()}
                        style={{ flex: 1, minWidth: 0, display: "inline-flex", alignItems: "center", gap: 4 }}
                      >
                        <IconExternalLink size={11} />
                        {row.video.replace("https://www.youtube.com/watch?v=", "")}
                      </Anchor>
                      <CopyIcon text={row.video} label="Copy video URL" />
                    </Group>
                  ) : (
                    <Text size="xs" c="dimmed">
                      —
                    </Text>
                  )}
                </Table.Td>
                <Table.Td>
                  <Badge size="xs" color={STATUS_COLOR[row.status]} variant="light">
                    {row.status}
                  </Badge>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </ScrollArea>
      <Group justify="space-between" px="sm" py={6}>
        <Text size="xs" c="dimmed">
          {rows.filter((r) => r.status !== "Pending").length} / {rows.length}
        </Text>
        <Text size="xs" c="dimmed">
          Click a row to select
        </Text>
      </Group>
    </Card>
  );
}

function CopyIcon({ text, label }: { text: string; label: string }) {
  return (
    <Tooltip label={label} withArrow>
      <ActionIcon
        variant="subtle"
        size="sm"
        onClick={(e) => {
          e.stopPropagation();
          navigator.clipboard.writeText(text);
          notifications.show({ color: "blue", message: `${label} ✓`, autoClose: 1500 });
        }}
      >
        <IconCopy size={12} />
      </ActionIcon>
    </Tooltip>
  );
}
