import { setTimeout as delay } from "node:timers/promises";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { createProjectBranding } from "./project-branding.js";
import { iconContract, projectIdSchema } from "./rpc.js";

type Thread = Awaited<ReturnType<BbPluginApi["sdk"]["threads"]["get"]>>;
type TitleSnapshot = Pick<Thread, "id" | "projectId" | "title" | "status" | "createdAt">;

const pageSize = 200;
const sweepInterval = 60_000;
const untitledGrace = 120_000;

function titleWithPrefix(
  thread: TitleSnapshot,
  prefix: string,
  previousPrefixes: string[],
): string | undefined {
  const { title } = thread;
  if (!title?.trim()) {
    // Give BB time to generate a title from the first message.
    if (thread.status === "active" || Date.now() - thread.createdAt < untitledGrace) return;
    return prefix;
  }
  if (title === prefix || title.startsWith(prefix + " ")) return;
  const previous = previousPrefixes.find(candidate =>
    title === candidate || title.startsWith(candidate + " "),
  );
  if (!previous) return prefix + " " + title;
  return prefix + title.slice(previous.length);
}

export default function projectTitlePrefix(bb: BbPluginApi) {
  const { projects, threads } = bb.sdk;
  const updating = new Set<string>();
  const branding = createProjectBranding(bb);

  bb.rpc.register(iconContract, {
    async icons({ keys }) {
      return Object.fromEntries(await Promise.all(keys.map(async id =>
        [id, (await branding.load(id)).icon?.revision ?? null] as const,
      )));
    },
  });

  bb.http.route("GET", "/project-icon", async context => {
    const id = projectIdSchema.safeParse(context.req.query("project"));
    if (!id.success) return new Response(null, { status: 400 });
    const { icon } = await branding.load(id.data);
    if (!icon) return new Response(null, { status: 404 });
    return new Response(icon.svg, {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=60",
      },
    });
  });

  async function applyPrefix(thread: TitleSnapshot, projectName: string) {
    if (updating.has(thread.id)) return;
    const { shortName, previousNames } = await branding.load(thread.projectId);
    const prefix = `[${shortName || projectName}]`;
    const previousPrefixes = [projectName, ...previousNames].map(name => `[${name}]`);
    if (updating.has(thread.id) || !titleWithPrefix(thread, prefix, previousPrefixes)) return;

    updating.add(thread.id);
    try {
      const latest = await threads.get({ threadId: thread.id });
      if (latest.projectId !== thread.projectId) return;
      const title = titleWithPrefix(latest, prefix, previousPrefixes);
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

        const activeProjects = [...new Set(snapshot.map(thread => thread.projectId))];
        for (let index = 0; !signal.aborted && index < activeProjects.length; index += 8) {
          await Promise.all(activeProjects.slice(index, index + 8).map(id => branding.load(id)));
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
