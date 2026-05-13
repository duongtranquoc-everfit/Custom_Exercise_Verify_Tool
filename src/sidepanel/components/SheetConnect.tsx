import { Button, Card, Group, Select, Stack, Text, TextInput } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconLink, IconPlugConnected, IconRefresh, IconUnlink } from "@tabler/icons-react";
import { useState } from "react";
import { autoDetectColumns, maxMappedIndex } from "../../services/columnMap.ts";
import {
  getRevisionId,
  getSheetValues,
  getSpreadsheetMeta,
  parseSheetUrl,
  tabRange,
  type SheetTab,
} from "../../services/sheets.ts";
import { useStore } from "../../shared/store.ts";
import {
  VERIFY_COLUMNS,
  type ColumnMap,
  type ExerciseRow,
  type SheetConfig,
  type VerifyColumn,
} from "../../shared/types.ts";
import { ColumnMapper } from "./ColumnMapper.tsx";

type Stage = "idle" | "tab-pick" | "map" | "loading";

export function SheetConnect() {
  const sheetConfig = useStore((s) => s.sheetConfig);
  const setSheetConfig = useStore((s) => s.setSheetConfig);
  const mergeRows = useStore((s) => s.mergeRowsFromSheet);
  const reset = useStore((s) => s.reset);

  const [stage, setStage] = useState<Stage>("idle");
  const [url, setUrl] = useState("");
  const [spreadsheetId, setSpreadsheetId] = useState("");
  const [spreadsheetTitle, setSpreadsheetTitle] = useState("");
  const [tabs, setTabs] = useState<SheetTab[]>([]);
  const [pickedTab, setPickedTab] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [autoMap, setAutoMap] = useState<ColumnMap>({});
  const [working, setWorking] = useState(false);

  if (sheetConfig) {
    return (
      <Card withBorder shadow="xs" padding="sm" radius="md">
        <Group justify="space-between" wrap="nowrap">
          <Stack gap={0} style={{ minWidth: 0 }}>
            <Text size="sm" fw={500} truncate>
              {sheetConfig.spreadsheetTitle}
            </Text>
            <Text size="xs" c="dimmed">
              Tab: {sheetConfig.tabName}
            </Text>
          </Stack>
          <Group gap={4}>
            <Button
              size="xs"
              variant="subtle"
              leftSection={<IconRefresh size={12} />}
              loading={working}
              onClick={async () => {
                setWorking(true);
                try {
                  await reloadRows(sheetConfig, mergeRows, setSheetConfig);
                  notifications.show({ color: "blue", message: "Reloaded from sheet" });
                } catch (err) {
                  notifications.show({ color: "red", message: errorMessage(err) });
                } finally {
                  setWorking(false);
                }
              }}
            >
              Reload
            </Button>
            <Button
              size="xs"
              variant="subtle"
              color="red"
              leftSection={<IconUnlink size={12} />}
              onClick={() => reset()}
            >
              Disconnect
            </Button>
          </Group>
        </Group>
      </Card>
    );
  }

  return (
    <Card withBorder shadow="xs" padding="sm" radius="md">
      <Stack gap="xs">
        {stage === "idle" && (
          <>
            <Text size="sm" fw={500}>
              Connect Google Sheet
            </Text>
            <TextInput
              placeholder="Paste Google Sheet URL"
              leftSection={<IconLink size={14} />}
              value={url}
              onChange={(e) => setUrl(e.currentTarget.value)}
            />
            <Button
              leftSection={<IconPlugConnected size={14} />}
              loading={working}
              disabled={!url.trim()}
              onClick={async () => {
                setWorking(true);
                try {
                  const { spreadsheetId: id } = parseSheetUrl(url);
                  const meta = await getSpreadsheetMeta(id);
                  setSpreadsheetId(id);
                  setSpreadsheetTitle(meta.title);
                  setTabs(meta.tabs);
                  setPickedTab(meta.tabs[0]?.title ?? null);
                  setStage(meta.tabs.length === 1 ? "map" : "tab-pick");
                  if (meta.tabs.length === 1 && meta.tabs[0]) {
                    await loadHeaders(id, meta.tabs[0].title, setHeaders, setAutoMap);
                  }
                } catch (err) {
                  notifications.show({ color: "red", message: errorMessage(err) });
                } finally {
                  setWorking(false);
                }
              }}
            >
              Connect
            </Button>
          </>
        )}

        {stage === "tab-pick" && (
          <>
            <Text size="sm" fw={500}>
              Pick a tab
            </Text>
            <Text size="xs" c="dimmed">
              {spreadsheetTitle}
            </Text>
            <Select
              data={tabs.map((t) => t.title)}
              value={pickedTab}
              onChange={setPickedTab}
              size="xs"
            />
            <Group justify="flex-end" gap="xs">
              <Button size="xs" variant="subtle" onClick={() => setStage("idle")}>
                Back
              </Button>
              <Button
                size="xs"
                loading={working}
                disabled={!pickedTab}
                onClick={async () => {
                  if (!pickedTab) return;
                  setWorking(true);
                  try {
                    await loadHeaders(spreadsheetId, pickedTab, setHeaders, setAutoMap);
                    setStage("map");
                  } catch (err) {
                    notifications.show({ color: "red", message: errorMessage(err) });
                  } finally {
                    setWorking(false);
                  }
                }}
              >
                Next
              </Button>
            </Group>
          </>
        )}

        {stage === "map" && (
          <ColumnMapper
            headers={headers}
            initialMap={autoMap}
            loading={working}
            onCancel={() => setStage(tabs.length > 1 ? "tab-pick" : "idle")}
            onConfirm={async (map) => {
              if (!pickedTab) return;
              setWorking(true);
              try {
                await loadAndStore({
                  spreadsheetId,
                  spreadsheetTitle,
                  tabName: pickedTab,
                  columnMap: map,
                  setSheetConfig,
                  mergeRows,
                });
                notifications.show({ color: "green", message: "Sheet loaded" });
                setStage("idle");
              } catch (err) {
                notifications.show({ color: "red", message: errorMessage(err) });
              } finally {
                setWorking(false);
              }
            }}
          />
        )}
      </Stack>
    </Card>
  );
}

async function loadHeaders(
  spreadsheetId: string,
  tabName: string,
  setHeaders: (h: string[]) => void,
  setAutoMap: (m: ColumnMap) => void
): Promise<void> {
  const range = `'${tabName.replace(/'/g, "''")}'!1:1`;
  const values = await getSheetValues(spreadsheetId, range);
  const headers = values[0] ?? [];
  setHeaders(headers);
  setAutoMap(autoDetectColumns(headers));
}

async function loadAndStore(args: {
  spreadsheetId: string;
  spreadsheetTitle: string;
  tabName: string;
  columnMap: ColumnMap;
  setSheetConfig: (c: SheetConfig | null) => void;
  mergeRows: (rows: ExerciseRow[]) => void;
}): Promise<void> {
  const lastCol = Math.max(maxMappedIndex(args.columnMap), 0);
  const range = tabRange(args.tabName, lastCol);
  const grid = await getSheetValues(args.spreadsheetId, range);
  const rows = gridToRows(grid, args.columnMap);
  const revisionId = await getRevisionId(args.spreadsheetId);

  const config: SheetConfig = {
    spreadsheetId: args.spreadsheetId,
    spreadsheetTitle: args.spreadsheetTitle,
    tabName: args.tabName,
    columnMap: args.columnMap,
    revisionId,
    snapshotRows: rows,
  };

  args.setSheetConfig(config);
  args.mergeRows(rows);
}

async function reloadRows(
  config: SheetConfig,
  mergeRows: (rows: ExerciseRow[]) => void,
  setSheetConfig: (c: SheetConfig) => void
): Promise<void> {
  const lastCol = Math.max(maxMappedIndex(config.columnMap), 0);
  const range = tabRange(config.tabName, lastCol);
  const grid = await getSheetValues(config.spreadsheetId, range);
  const rows = gridToRows(grid, config.columnMap);
  const revisionId = await getRevisionId(config.spreadsheetId);
  mergeRows(rows);
  setSheetConfig({ ...config, revisionId, snapshotRows: rows });
}

function gridToRows(grid: string[][], map: ColumnMap): ExerciseRow[] {
  if (grid.length <= 1) return [];
  const data = grid.slice(1);
  const titleIdx = map.title;
  const videoIdx = map.video;
  if (titleIdx == null || videoIdx == null) return [];

  const rows: ExerciseRow[] = [];
  for (let i = 0; i < data.length; i++) {
    const raw = data[i] ?? [];
    const title = (raw[titleIdx] ?? "").toString().trim();
    if (!title) continue;
    const values: Partial<Record<VerifyColumn, string>> = {};
    for (const col of VERIFY_COLUMNS) {
      const idx = map[col];
      if (idx != null) values[col] = (raw[idx] ?? "").toString();
    }
    rows.push({
      rowIndex: i + 1,
      title,
      video: (raw[videoIdx] ?? "").toString(),
      values,
      status: "Pending",
      dirty: false,
      selected: true,
    });
  }
  return rows;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err && "message" in err) return String((err as any).message);
  return String(err);
}
