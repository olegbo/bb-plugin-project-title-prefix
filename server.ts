import { setTimeout as delay } from "node:timers/promises";
import type { BbPluginApi } from "@get-bb/plugin-sdk";

type Thread = Awaited<ReturnType<BbPluginApi["sdk"]["threads"]["get"]>>;
type TitleSnapshot = Pick<Thread, "id" | "projectId" | "title" | "status" | "createdAt">;

const pageSize = 200;
const sweepInterval = 60_000;
const untitledGrace = 120_000;

function titleWithPrefix(thread: TitleSnapshot, prefix: string): string | undefined {
  const { title } = thread;
  if (!title?.trim()) {
    // Give BB time to generate a title from the first message.
    if (thread.status === "active" || Date.now() - thread.createdAt < untitledGrace) return;
    return prefix;
  }
  if (title === prefix || title.startsWith(prefix + " ")) return;
  return prefix + " " + title;
}

export default function projectTitlePrefix(bb: BbPluginApi) {
  const { projects, threads } = bb.sdk;
  const updating = new Set<string>();

  async function applyPrefix(thread: TitleSnapshot, projectName: string) {
    const prefix = `[${projectName}]`;
    if (updating.has(thread.id) || !titleWithPrefix(thread, prefix)) return;

    updating.add(thread.id);
    try {
      const latest = await threads.get({ threadId: thread.id });
      if (latest.projectId !== thread.projectId) return;
      const title = titleWithPrefix(latest, prefix);
      if (title) await threads.update({ threadId: thread.id, title });
    } catch (error) {
      bb.log.warn(`Could not add project prefix to ${thread.id}: ${String(error)}`);
    } finally {
      updating.delete(thread.id);
    }
  }

  async function onThread(thread: TitleSnapshot) {
    if (!thread.title) return;
    const project = await projects.get({ projectId: thread.projectId });
    await applyPrefix(thread, project.name);
  }

  bb.events.on("thread.created", ({ thread }) => onThread(thread));
  bb.events.on("thread.idle", ({ thread }) => onThread(thread));

  bb.background.service("title-reconciliation", {
    async start(signal) {
      while (!signal.aborted) {
        const projectList = await projects.list({ includePersonal: true, signal });
        const names = new Map(projectList.map(project => [project.id, project.name]));
        const snapshot: TitleSnapshot[] = [];

        // Snapshot both lists before updates, which can change list ordering.
        for (const archived of [false, true]) {
          for (let offset = 0; !signal.aborted; offset += pageSize) {
            const page = await threads.list({ archived, includeHidden: true, limit: pageSize, offset, signal });
            snapshot.push(...page);
            if (page.length < pageSize) break;
          }
        }

        for (const thread of snapshot) {
          if (signal.aborted) return;
          const name = names.get(thread.projectId);
          if (name) await applyPrefix(thread, name);
        }

        await delay(sweepInterval, undefined, { signal }).catch(error => {
          if (!signal.aborted) throw error;
        });
      }
    },
  });
}
