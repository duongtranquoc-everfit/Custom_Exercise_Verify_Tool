import { useEffect, useState } from "react";
import { ActionIcon, AppShell, Group, Tabs, Text, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconLock, IconPlayerPlay, IconRobot, IconSettings } from "@tabler/icons-react";
import { useStore } from "../shared/store.ts";
import type { RuntimeMessage } from "../shared/types.ts";
import { Tab1Video } from "./tabs/Tab1Video.tsx";
import { Tab2Verify } from "./tabs/Tab2Verify.tsx";
import { SettingsDrawer } from "./components/SettingsDrawer.tsx";

export function App() {
  const tab1Done = useStore((s) => s.tab1.done);
  const fillVideo = useStore((s) => s.fillVideo);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    function handleMessage(msg: RuntimeMessage) {
      if (msg.type !== "videoCaptured") return;
      if (!msg.url) {
        notifications.show({ color: "red", message: "Could not extract video ID from URL" });
        return;
      }
      const idx = useStore.getState().tab1.selectedRowIdx;
      if (idx == null) {
        notifications.show({ color: "red", message: "Please select a row first" });
        return;
      }
      fillVideo(idx, msg.url);
      notifications.show({ color: "blue", message: `Video saved to row ${idx + 1}` });
    }
    chrome.runtime.onMessage.addListener(handleMessage);
    return () => chrome.runtime.onMessage.removeListener(handleMessage);
  }, [fillVideo]);

  return (
    <AppShell header={{ height: 48 }} padding="sm">
      <AppShell.Header>
        <Group h="100%" px="sm" justify="space-between">
          <Group gap="xs">
            <IconRobot size={18} />
            <Text fw={600} size="sm">
              Custom Exercise Tool
            </Text>
          </Group>
          <ActionIcon variant="subtle" onClick={() => setSettingsOpen(true)}>
            <IconSettings size={16} />
          </ActionIcon>
        </Group>
      </AppShell.Header>

      <AppShell.Main>
        <Tabs defaultValue="video" keepMounted={false}>
          <Tabs.List>
            <Tabs.Tab value="video" leftSection={<IconPlayerPlay size={14} />}>
              Video Fill
            </Tabs.Tab>
            <Tooltip label="Finish Tab 1 write-back first" disabled={tab1Done}>
              <Tabs.Tab
                value="verify"
                leftSection={tab1Done ? <IconRobot size={14} /> : <IconLock size={14} />}
                disabled={!tab1Done}
              >
                Gemini Verify
              </Tabs.Tab>
            </Tooltip>
          </Tabs.List>

          <Tabs.Panel value="video" pt="sm">
            <Tab1Video />
          </Tabs.Panel>

          <Tabs.Panel value="verify" pt="sm">
            <Tab2Verify />
          </Tabs.Panel>
        </Tabs>
      </AppShell.Main>

      <SettingsDrawer opened={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </AppShell>
  );
}
