import { useEffect } from "react";
import {
  definePluginApp,
  experimental_usePluginId,
  experimental_useRpcKeyedQuery,
  experimental_useSidebarThreads,
} from "@get-bb/plugin-sdk/app";
import { iconContract } from "./rpc.js";

function ProjectIcons() {
  const pluginId = experimental_usePluginId();
  const { threads } = experimental_useSidebarThreads();
  const keys = [...new Set(threads.map(thread => thread.projectId))];
  const { data, refetch } = experimental_useRpcKeyedQuery({
    contract: iconContract,
    method: "icons",
    keys,
  });

  useEffect(() => {
    const timer = window.setInterval(() => void refetch(), 60_000);
    return () => window.clearInterval(timer);
  }, [refetch]);

  if (!data) return null;

  const rows = new Map<string, string[]>();
  for (const thread of threads) {
    if (!data[thread.projectId] || !/^[a-zA-Z0-9_-]+$/.test(thread.id)) continue;
    const selector = `a[data-sidebar-thread-id="${thread.id}"] + .contents > span::before`;
    const selectors = rows.get(thread.projectId) ?? [];
    selectors.push(selector);
    rows.set(thread.projectId, selectors);
  }

  const styles = [];
  for (const [id, selectors] of rows) {
    const icon = data[id];
    if (!icon || !/^[a-f0-9]{64}$/.test(icon)) continue;
    const source = `/api/v1/plugins/${encodeURIComponent(pluginId)}/http/project-icon?project=${encodeURIComponent(id)}&v=${icon}`;
    styles.push(`${selectors.join(",\n")} {
      content: "";
      flex: 0 0 1rem;
      height: 1rem;
      margin-inline-end: 0.25rem;
      background: center / contain no-repeat url("${source}");
    }`);
  }
  return styles.length ? <style>{styles.join("\n")}</style> : null;
}

export default definePluginApp(app => {
  app.slots.experimental_appOverlay({ id: "project-icons", component: ProjectIcons });
});
