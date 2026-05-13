import { Button, Group, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconCircleCheck, IconPlayerSkipForward, IconUpload } from "@tabler/icons-react";
import { useState } from "react";
import {
  applyWriteback,
  computeDiff,
  dropConflicts,
  type DiffResult,
} from "../../services/writeback.ts";
import { useStore } from "../../shared/store.ts";
import type { ExerciseRow, InputColumn } from "../../shared/types.ts";
import { SheetConnect } from "../components/SheetConnect.tsx";
import { RowTable } from "../components/RowTable.tsx";
import { ConflictModal } from "../components/ConflictModal.tsx";

const TAB1_COLUMNS: InputColumn[] = ["video"];

export function Tab1Video() {
  const rows = useStore((s) => s.rows);
  const sheetConfig = useStore((s) => s.sheetConfig);
  const selectedIdx = useStore((s) => s.tab1.selectedRowIdx);
  const skipRow = useStore((s) => s.skipRow);
  const verifyAllPendingVideos = useStore((s) => s.verifyAllPendingVideos);
  const setSheetConfig = useStore((s) => s.setSheetConfig);
  const setTab1Done = useStore((s) => s.setTab1Done);

  const [diff, setDiff] = useState<DiffResult | null>(null);
  const [working, setWorking] = useState(false);

  const pendingCount = rows.filter((r) => r.status === "Pending").length;
  const filledCount = rows.filter((r) => r.status === "Filled").length;

  async function handleWriteBack() {
    if (!sheetConfig) return;
    setWorking(true);
    try {
      const d = await computeDiff({
        config: sheetConfig,
        localRows: rows,
        rowFilter: (r) => r.status === "Filled",
        columnsToWrite: TAB1_COLUMNS,
        valueOf: (r, col) => (col === "video" ? r.video : ""),
      });

      if (d.conflicts.length === 0 && d.skipped.length === 0) {
        await commit(d, new Set());
        return;
      }
      setDiff(d);
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) });
    } finally {
      setWorking(false);
    }
  }

  async function commit(d: DiffResult, conflictsToSkip: Set<string>) {
    if (!sheetConfig) return;
    setWorking(true);
    try {
      const filtered = dropConflicts(d.toWrite, conflictsToSkip);
      const { writtenTitles } = await applyWriteback({ config: sheetConfig, toWrite: filtered });

      // Tab 1 wb commits video to sheet — keep status as Filled so Tab 2 can still pick it up.
      // Snapshot update below records the synced state. "Done" is reserved for Tab 2 wb (terminal).

      setSheetConfig({
        ...sheetConfig,
        revisionId: d.newRevisionId,
        snapshotRows: applyWrittenToSnapshot(d.currentSheetSnapshot, filtered),
      });

      setTab1Done(true);
      setDiff(null);
      notifications.show({
        color: "green",
        message: `Wrote ${writtenTitles.length} row${writtenTitles.length === 1 ? "" : "s"}. Tab 2 unlocked.`,
      });
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) });
    } finally {
      setWorking(false);
    }
  }

  return (
    <Stack gap="sm">
      <SheetConnect />
      <RowTable />

      {pendingCount === 0 && filledCount > 0 && (
        <Text size="sm" c="green">
          All rows resolved. Write back to sync.
        </Text>
      )}

      <Group grow>
        <Button
          variant="light"
          color="orange"
          leftSection={<IconPlayerSkipForward size={14} />}
          disabled={selectedIdx == null}
          onClick={() => selectedIdx != null && skipRow(selectedIdx)}
        >
          Skip Row
        </Button>
        <Button
          variant="light"
          color="green"
          leftSection={<IconCircleCheck size={14} />}
          onClick={() => {
            const before = rows.filter((r) => r.status === "Pending" && r.video).length;
            if (before === 0) {
              notifications.show({ color: "gray", message: "No pending rows with video to verify" });
              return;
            }
            verifyAllPendingVideos();
            notifications.show({
              color: "green",
              message: `Marked ${before} row${before === 1 ? "" : "s"} as Filled`,
            });
          }}
        >
          Verify All
        </Button>
      </Group>
      <Button
        leftSection={<IconUpload size={14} />}
        disabled={working}
        loading={working}
        onClick={handleWriteBack}
      >
        {filledCount > 0 ? `Write Back (${filledCount})` : "Write Back"}
      </Button>

      <Text size="xs" c="dimmed" ta="center">
        Filled {filledCount} · Pending {pendingCount} · Total {rows.length}
      </Text>

      <ConflictModal
        opened={diff != null}
        conflicts={diff?.conflicts ?? []}
        skipped={diff?.skipped ?? []}
        loading={working}
        onCancel={() => setDiff(null)}
        onApply={(skipSet) => diff && commit(diff, skipSet)}
      />
    </Stack>
  );
}

function applyWrittenToSnapshot(
  snapshot: ExerciseRow[],
  toWrite: ReturnType<typeof dropConflicts>
): ExerciseRow[] {
  const updates = new Map<string, Map<string, string>>();
  for (const entry of toWrite) {
    const m = updates.get(entry.row.title) ?? new Map<string, string>();
    for (const u of entry.updates) m.set(u.col, u.value);
    updates.set(entry.row.title, m);
  }
  return snapshot.map((row) => {
    const m = updates.get(row.title);
    if (!m) return row;
    const next: ExerciseRow = { ...row, values: { ...row.values } };
    for (const [col, val] of m) {
      if (col === "title") next.title = val;
      else if (col === "video") next.video = val;
      else (next.values as Record<string, string>)[col] = val;
    }
    return next;
  });
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err && "message" in err) return String((err as any).message);
  return String(err);
}
