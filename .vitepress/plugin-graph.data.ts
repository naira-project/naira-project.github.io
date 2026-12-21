import { defineLoader } from "vitepress";
import { parse } from "yaml";
import type { PluginGraphDocument, RawPlugin } from "./theme/components/schema-explorer/types";

const REPO = "naira-project/community-plugins";
// Override to build against another branch, tag or commit (e.g. before a plugin PR is merged).
const REF = process.env.PLUGIN_INDEX_REF || "main";
const NAME_PREFIX = "io.github.naira-project.";
const MANIFEST = /^plugins\/(io\.github\.naira-project\.[^/]+)\/naira-plugin\.yaml$/;

// VitePress generates the named `data` export for client imports of data loaders.
export declare const data: PluginGraphDocument;

async function get(url: string): Promise<Response> {
  const headers: Record<string, string> = {};
  const token = process.env.GITHUB_TOKEN;
  // Never send the token to hosts other than the GitHub API.
  if (token && url.startsWith("https://api.github.com/")) {
    headers.Authorization = `Bearer ${token}`;
  }
  let response: Response;
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
  } catch (error) {
    throw new Error(`Unable to fetch ${url}.`, { cause: error });
  }
  if (!response.ok) {
    throw new Error(`Unable to fetch ${url}: HTTP ${response.status} ${response.statusText}`);
  }
  return response;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function parseManifest(source: string, path: string, directory: string): RawPlugin {
  const fail = (message: string): never => {
    throw new Error(`Invalid plugin manifest ${REPO}@${REF}:${path}: ${message}`);
  };

  let manifest: unknown;
  try {
    manifest = parse(source);
  } catch (error) {
    throw new Error(`Unable to parse plugin manifest ${REPO}@${REF}:${path}.`, { cause: error });
  }
  if (!isRecord(manifest)) return fail("expected a YAML mapping.");
  if (manifest.kind !== "Plugin") return fail('"kind" must be "Plugin".');

  const { metadata, spec } = manifest;
  if (!isRecord(metadata) || typeof metadata.name !== "string") {
    return fail('"metadata.name" must be a string.');
  }
  if (metadata.name !== directory) {
    return fail(`"metadata.name" (${metadata.name}) must match the directory name (${directory}).`);
  }
  if (!isRecord(spec) || typeof spec.displayName !== "string" || !spec.displayName.trim()) {
    return fail('"spec.displayName" must be a non-empty string.');
  }

  const collects = spec.collects ?? {};
  if (!isRecord(collects)) return fail('"spec.collects" must be a mapping.');
  const nodes = collects.nodes ?? [];
  const relations = collects.relations ?? [];
  if (!Array.isArray(nodes)) return fail('"spec.collects.nodes" must be an array.');
  if (!Array.isArray(relations)) return fail('"spec.collects.relations" must be an array.');

  return {
    plugin: metadata.name.slice(NAME_PREFIX.length),
    label: spec.displayName,
    nodes: nodes as string[],
    relations: relations as RawPlugin["relations"],
  };
}

function validatePluginGraph(value: unknown): PluginGraphDocument {
  if (
    !value ||
    typeof value !== "object" ||
    !Array.isArray((value as { plugins?: unknown }).plugins)
  ) {
    throw new Error("Expected plugin graph YAML to contain a plugins array.");
  }

  const plugins = (value as { plugins: unknown[] }).plugins;
  const seenIds = new Set<string>();
  for (const [index, entry] of plugins.entries()) {
    if (!entry || typeof entry !== "object") {
      throw new Error(`Plugin graph entry ${index + 1} must be an object.`);
    }
    const plugin = entry as Record<string, unknown>;
    if (typeof plugin.plugin !== "string" || !plugin.plugin.trim()) {
      throw new Error(`Plugin graph entry ${index + 1} must have a plugin ID.`);
    }
    if (typeof plugin.label !== "string" || !plugin.label.trim()) {
      throw new Error(`Plugin graph entry "${plugin.plugin}" must have a label.`);
    }
    if (seenIds.has(plugin.plugin)) {
      throw new Error(`Duplicate plugin ID "${plugin.plugin}".`);
    }
    seenIds.add(plugin.plugin);
    if (!Array.isArray(plugin.nodes) || !plugin.nodes.every((node) => typeof node === "string")) {
      throw new Error(`Plugin graph entry "${plugin.plugin}" must have a string nodes array.`);
    }
    if (!Array.isArray(plugin.relations)) {
      throw new Error(`Plugin graph entry "${plugin.plugin}" must have a relations array.`);
    }
    for (const [relationIndex, relation] of (plugin.relations as unknown[]).entries()) {
      if (!relation || typeof relation !== "object") {
        throw new Error(
          `Relation ${relationIndex + 1} in plugin "${plugin.plugin}" must define kind, from, and to.`,
        );
      }
      const candidate = relation as Record<string, unknown>;
      if (
        typeof candidate.kind !== "string" ||
        typeof candidate.from !== "string" ||
        typeof candidate.to !== "string"
      ) {
        throw new Error(
          `Relation ${relationIndex + 1} in plugin "${plugin.plugin}" must define kind, from, and to.`,
        );
      }
    }
  }

  const declared = new Set(plugins.flatMap((entry) => (entry as { nodes: string[] }).nodes));
  for (const entry of plugins as PluginGraphDocument["plugins"]) {
    for (const relation of entry.relations) {
      for (const end of [relation.from, relation.to]) {
        if (!declared.has(end)) {
          throw new Error(
            `Relation "${relation.kind}" in "${entry.plugin}" references undeclared node kind "${end}".`,
          );
        }
      }
    }
  }

  return value as PluginGraphDocument;
}

export default defineLoader({
  async load() {
    const api = `https://api.github.com/repos/${REPO}`;
    // Resolve the ref once so every manifest comes from the same commit.
    const { sha } = (await (await get(`${api}/commits/${encodeURIComponent(REF)}`)).json()) as {
      sha: string;
    };
    const { tree, truncated } = (await (
      await get(`${api}/git/trees/${sha}?recursive=1`)
    ).json()) as { tree: { path: string }[]; truncated: boolean };

    const manifests = tree
      .map(({ path }) => ({ path, match: MANIFEST.exec(path) }))
      .filter((entry): entry is { path: string; match: RegExpExecArray } => entry.match !== null)
      .sort((a, b) => a.path.localeCompare(b.path));
    if (truncated || manifests.length === 0) {
      throw new Error(
        `Incomplete plugin index for ${REPO}@${REF} (${sha}): found ${manifests.length} manifests${truncated ? ", tree truncated" : ""}.`,
      );
    }

    const plugins = await Promise.all(
      manifests.map(async ({ path, match }) => {
        const url = `https://raw.githubusercontent.com/${REPO}/${sha}/${path}`;
        return parseManifest(await (await get(url)).text(), path, match[1]);
      }),
    );

    return validatePluginGraph({ plugins });
  },
});
