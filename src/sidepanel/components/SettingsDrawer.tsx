import { Button, Drawer, NumberInput, Slider, Stack, Text, TextInput, Divider } from "@mantine/core";
import { useStore } from "../../shared/store.ts";

type Props = { opened: boolean; onClose: () => void };

export function SettingsDrawer({ opened, onClose }: Props) {
  const tab2 = useStore((s) => s.tab2);
  const setTab2 = useStore((s) => s.setTab2Job);
  const reset = useStore((s) => s.reset);

  return (
    <Drawer opened={opened} onClose={onClose} position="right" title="Settings" size="sm">
      <Stack>
        <TextInput
          label="Gemini Gem URL"
          placeholder="https://gemini.google.com/gem/..."
          value={tab2.gemUrl}
          onChange={(e) => setTab2({ gemUrl: e.currentTarget.value })}
        />
        <Stack gap={4}>
          <Text size="sm">Batch size: {tab2.batchSize}</Text>
          <Slider
            min={1}
            max={20}
            value={tab2.batchSize}
            onChange={(v) => setTab2({ batchSize: v })}
            marks={[
              { value: 1, label: "1" },
              { value: 5, label: "5" },
              { value: 10, label: "10" },
              { value: 20, label: "20" },
            ]}
          />
        </Stack>
        <NumberInput
          label="Max wait per response (ms)"
          value={tab2.maxWaitMs}
          onChange={(v) => setTab2({ maxWaitMs: typeof v === "number" ? v : 90000 })}
          min={10000}
          max={300000}
          step={5000}
        />
        <Divider my="xs" />
        <Button color="red" variant="light" onClick={reset}>
          Reset all data
        </Button>
      </Stack>
    </Drawer>
  );
}
