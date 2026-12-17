import { createHash } from "node:crypto";
import { experimental_BbHttpError as BbHttpError, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

const configPath = ".bb/project-title.json";
const defaultIconPaths = [".idea/icon.svg", "icon.svg"];
const maxIconBytes = 2 * 1024 * 1024;
const cacheMs = 60_000;

const configSchema = z.object({
  shortName: z.string().trim().min(1).max(24).regex(/^[^\[\]\p{C}]+$/u).optional(),
  icon: z.string().max(240).optional(),
});

type Aliases = { shortName?: string | null; previousNames: string[] };
type Branding = Aliases & { icon?: { svg: string; revision: string } };

function projectSvgPath(path: string): boolean {
  return /\.svg$/i.test(path) && !/[\\:\p{C}]/u.test(path) &&
    path.split("/").every(part => part !== "" && part !== "." && part !== "..");
}

function svgImage(content: Buffer): Branding["icon"] {
  const svg = content.toString("utf8").trim().replace(/^<\?xml\s[^?]*\?>\s*/, "");
  if (/<!DOCTYPE|<!ENTITY/i.test(svg) || !/^(?:<!--[\s\S]*?-->\s*)*<svg(?=[\s/>])/i.test(svg)) return;
  return { svg, revision: createHash("sha256").update(svg).digest("hex") };
}

export function createProjectBranding(bb: BbPluginApi) {
  const cache = new Map<string, { expires: number; value: Promise<Branding> }>();

  async function read(projectId: string, hostId: string, path: string, maxBytes: number) {
    try {
      const file = await bb.sdk.projects.fileContent({ projectId, hostId, path, signal: AbortSignal.timeout(5_000) });
      if (file.sizeBytes > maxBytes) return;
      const bytes = Buffer.from(file.content, file.contentEncoding);
      if (bytes.length <= maxBytes) return bytes;
    } catch (error) {
      if (!(error instanceof BbHttpError) || error.status !== 404) throw error;
    }
  }

  function load(projectId: string): Promise<Branding> {
    const cached = cache.get(projectId);
    if (cached && cached.expires > Date.now()) return cached.value;
    async function refresh(): Promise<Branding> {
      const key = `short-names:${projectId}`;
      const stored = (await bb.storage.kv.get<Aliases>(key)) ?? { previousNames: [] };
      const project = await bb.sdk.projects.get({ projectId }).catch(() => undefined);
      const source = project?.sources.find(item => item.type === "local_path" && item.isDefault)
        ?? project?.sources.find(item => item.type === "local_path");
      if (!source?.hostId) return stored;
      const { hostId } = source;

      let config: z.infer<typeof configSchema> | undefined;
      let shortName = stored.shortName ?? undefined;
      try {
        const raw = await read(projectId, hostId, configPath, 4096);
        if (raw) config = configSchema.parse(JSON.parse(raw.toString("utf8")));
        shortName = config?.shortName;
      } catch {
        // Do not remove an existing alias during a source outage or an incomplete edit.
      }
      let previousNames = stored.previousNames;
      if (shortName !== (stored.shortName ?? undefined)) {
        previousNames = stored.shortName
          ? [stored.shortName, ...previousNames.filter(name => name !== stored.shortName)].slice(0, 16)
          : previousNames;
        await bb.storage.kv.set(key, { shortName: shortName ?? null, previousNames });
      }

      const override = config?.icon;
      const candidates = new Set(
        override && projectSvgPath(override) ? [override, ...defaultIconPaths] : defaultIconPaths,
      );
      for (const path of candidates) {
        const file = await read(projectId, hostId, path, maxIconBytes).catch(() => undefined);
        const icon = file && svgImage(file);
        if (icon) return { shortName, icon, previousNames };
      }
      return { shortName, previousNames };
    }

    const value = refresh();
    cache.set(projectId, { value, expires: Date.now() + cacheMs });
    return value;
  }

  return { load };
}
