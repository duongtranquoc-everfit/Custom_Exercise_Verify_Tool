import { Button, Group, Progress, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconCheckbox,
  IconPlayerPause,
  IconPlayerPlay,
  IconRefresh,
  IconSquare,
  IconUpload,
} from "@tabler/icons-react";
import { useState } from "react";
import { pauseRunner, startRunner } from "../../services/geminiRunner.ts";
import {
  applyWriteback,
  computeDiff,
  dropConflicts,
  type DiffResult,
} from "../../services/writeback.ts";
import { useStore } from "../../shared/store.ts";
import { VERIFY_COLUMNS, type ExerciseRow, type InputColumn } from "../../shared/types.ts";
import { VerifyTable } from "../components/VerifyTable.tsx";
import { ConflictModal } from "../components/ConflictModal.tsx";

const TAB2_COLUMNS: InputColumn[] = [...VERIFY_COLUMNS];

export function Tab2Verify() {
  const rows = useStore((s) => s.rows);
  const sheetConfig = useStore((s) => s.sheetConfig);
  const tab2 = useStore((s) => s.tab2);
  const setRowStatus = useStore((s) => s.setRowStatus);
  const setSheetConfig = useStore((s) => s.setSheetConfig);
  const setAllSelected = useStore((s) => s.setAllSelected);
  const setSelectedWhere = useStore((s) => s.setSelectedWhere);

  const [diff, setDiff] = useState<DiffResult | null>(null);
  const [working, setWorking] = useState(false);

  const verifiedCount = rows.filter((r) => r.status === "Verified").length;
  const failedCount = rows.filter((r) => r.status === "Failed").length;
  const selectedRunnable = rows.filter(
    (r) =>
      r.selected !== false &&
      !!r.video &&
      r.status !== "Verified" &&
      r.status !== "Failed" &&
      r.status !== "Skipped"
  ).length;
  const eligibleTotal = rows.filter((r) => !!r.video && r.status !== "Skipped").length;
  const progress = eligibleTotal === 0 ? 0 : (verifiedCount / eligibleTotal) * 100;
  const writeBackCount = rows.filter((r) => r.status === "Verified" || (r.dirty && r.status !== "Failed")).length;
  const totalSelected = rows.filter((r) => r.selected !== false).length;

  async function handleStart() {
    if (!tab2.gemUrl) {
      notifications.show({ color: "red", message: "Set Gem URL in Settings first" });
      return;
    }
    notifications.show({ color: "blue", message: "Verify job started" });
    void startRunner({
      onProgress: (msg) => notifications.show({ color: "blue", message: msg, autoClose: 1500 }),
      onError: (msg) => notifications.show({ color: "red", message: msg }),
    });
  }

  function handlePause() {
    pauseRunner();
    notifications.show({ color: "orange", message: "Job paused" });
  }

  async function handleWriteBack() {
    if (!sheetConfig) return;
    setWorking(true);
    try {
      const d = await computeDiff({
        config: sheetConfig,
        localRows: rows,
        rowFilter: (r) => r.status === "Verified" || (r.dirty && r.status !== "Failed"),
        columnsToWrite: TAB2_COLUMNS,
        valueOf: (r, col) => (r.values as Record<string, string | undefined>)[col] ?? "",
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
      const writtenSet = new Set(writtenTitles);
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]!;
        if (writtenSet.has(row.title) && row.status === "Verified") {
          setRowStatus(i, "Done");
        }
      }
      setSheetConfig({
        ...sheetConfig,
        revisionId: d.newRevisionId,
        snapshotRows: applyWrittenToSnapshot(d.currentSheetSnapshot, filtered),
      });
      setDiff(null);
      notifications.show({
        color: "green",
        message: `Wrote ${writtenTitles.length} row${writtenTitles.length === 1 ? "" : "s"}`,
      });
    } catch (err) {
      notifications.show({ color: "red", message: errorMessage(err) });
    } finally {
      setWorking(false);
    }
  }

  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">
        Verify and enrich exercises via your Gemini Gem (Thinking mode). Configure the Gem URL in Settings.
      </Text>

      <Progress value={progress} striped animated={tab2.jobStatus === "running"} />
      <Text size="xs" c="dimmed" ta="center">
        Verified {verifiedCount} · Failed {failedCount} · Selected to run {selectedRunnable} · Eligible {eligibleTotal} / {rows.length}
      </Text>

      <Group gap="xs" justify="space-between">
        <Text size="xs" c="dimmed">
          {totalSelected} / {rows.length} ticked
        </Text>
        <Group gap={4}>
          <Button
            size="compact-xs"
            variant="subtle"
            leftSection={<IconCheckbox size={12} />}
            onClick={() => setAllSelected(true)}
          >
            All
          </Button>
          <Button
            size="compact-xs"
            variant="subtle"
            leftSection={<IconSquare size={12} />}
            onClick={() => setAllSelected(false)}
          >
            None
          </Button>
          <Button
            size="compact-xs"
            variant="subtle"
            onClick={() =>
              setSelectedWhere(
                (r) =>
                  !!r.video &&
                  r.status !== "Verified" &&
                  r.status !== "Failed" &&
                  r.status !== "Skipped"
              )
            }
          >
            Pending only
          </Button>
          <Button
            size="compact-xs"
            variant="subtle"
            color="red"
            onClick={() => setSelectedWhere((r) => r.status === "Failed")}
          >
            Failed only
          </Button>
        </Group>
      </Group>

      <VerifyTable />

      <Group grow>
        {tab2.jobStatus === "running" ? (
          <Button
            color="orange"
            variant="light"
            leftSection={<IconPlayerPause size={14} />}
            onClick={handlePause}
          >
            Pause
          </Button>
        ) : (
          <Button
            leftSection={<IconPlayerPlay size={14} />}
            disabled={selectedRunnable === 0 || !tab2.gemUrl}
            onClick={handleStart}
          >
            {tab2.jobStatus === "paused" ? "Resume" : `Start Verify (${selectedRunnable})`}
          </Button>
        )}
        <Button variant="light" leftSection={<IconRefresh size={14} />} disabled>
          Refresh from Sheet
        </Button>
      </Group>

      <Button
        leftSection={<IconUpload size={14} />}
        disabled={working}
        loading={working}
        onClick={handleWriteBack}
      >
        {writeBackCount > 0 ? `Write Back (${writeBackCount})` : "Write Back to Sheet"}
      </Button>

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
