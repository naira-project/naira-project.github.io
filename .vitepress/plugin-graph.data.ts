import { defineLoader } from "vitepress";
import { parse } from "yaml";
import type {
  PluginGraphDocument,
  RawPlugin,
  RawRelation,
} from "./theme/components/schema-explorer/types";

const REPO = "naira-project/community-plugins";
const BRANCH = "main";
const API_URL = `https://api.github.com/repos/${REPO}`;
const RAW_URL = `https://raw.githubusercontent.com/${REPO}`;
const NAME_PREFIX = "io.github.naira-project.";
// Captures the plugin directory name. Community plugins do not match.
const MANIFEST_PATH = /^plugins\/(io\.github\.naira-project\.[^/]+)\/naira-plugin\.yaml$/;

// VitePress generates the named `data` export for client imports of data loaders.
export declare const data: PluginGraphDocument;

/** Fetches a URL. Throws on network errors, timeouts and non-2xx responses. */
async function get(url: string): Promise<Response> {
  const headers: Record<string, string> = {};
  const token = process.env.GITHUB_TOKEN;
  // Never send the token to hosts other than the GitHub API.
  if (token && url.startsWith(API_URL)) {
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

async function getLatestCommitSha(): Promise<string> {
  const response = await get(`${API_URL}/commits/${BRANCH}`);
  const { sha } = (await response.json()) as { sha: string };
  return sha;
}

/** Lists manifest paths at the given commit. Throws rather than return a partial or empty list. */
async function listManifestPaths(sha: string): Promise<string[]> {
  const response = await get(`${API_URL}/git/trees/${sha}?recursive=1`);
  const { tree, truncated } = (await response.json()) as {
    tree: { path: string }[];
    truncated: boolean;
  };
  if (truncated) {
    throw new Error(`File tree of ${REPO}@${sha} is truncated.`);
  }

  const paths = tree.map(({ path }) => path).filter((path) => MANIFEST_PATH.test(path));
  if (paths.length === 0) {
    throw new Error(`No plugin manifests found in ${REPO}@${sha}.`);
  }
  return paths.sort((a, b) => a.localeCompare(b));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isRelation(value: unknown): value is RawRelation {
  return isRecord(value) && [value.kind, value.from, value.to].every(isString);
}

/**
 * Converts a manifest into a graph entry. A missing `spec.collects` yields no nodes and relations.
 * `path` must match MANIFEST_PATH. Throws if the manifest is invalid.
 */
function parseManifest(source: string, path: string): RawPlugin {
  const fail = (message: string, cause?: unknown): never => {
    throw new Error(`Invalid plugin manifest ${path}: ${message}`, { cause });
  };

  let manifest: unknown;
  try {
    manifest = parse(source);
  } catch (error) {
    return fail("not valid YAML.", error);
  }
  if (!isRecord(manifest)) return fail("expected a YAML mapping.");
  if (manifest.kind !== "Plugin") return fail('"kind" must be "Plugin".');

  const { metadata, spec } = manifest;
  const directory = path.split("/")[1];
  if (!isRecord(metadata) || metadata.name !== directory) {
    return fail(`"metadata.name" must be "${directory}".`);
  }
  if (!isRecord(spec) || !isString(spec.displayName) || !spec.displayName.trim()) {
    return fail('"spec.displayName" must be a non-empty string.');
  }

  const collects = spec.collects ?? {};
  if (!isRecord(collects)) return fail('"spec.collects" must be a mapping.');

  const nodes = collects.nodes ?? [];
  if (!Array.isArray(nodes) || !nodes.every(isString)) {
    return fail('"spec.collects.nodes" must be an array of strings.');
  }
  const relations = collects.relations ?? [];
  if (!Array.isArray(relations) || !relations.every(isRelation)) {
    return fail('"spec.collects.relations" must be an array of {kind, from, to}.');
  }

  return {
    plugin: directory.slice(NAME_PREFIX.length),
    label: spec.displayName,
    nodes,
    relations,
  };
}

async function fetchPlugin(sha: string, path: string): Promise<RawPlugin> {
  const response = await get(`${RAW_URL}/${sha}/${path}`);
  return parseManifest(await response.text(), path);
}

/**
 * Throws if a relation points to a node kind that no plugin declares.
 * A plugin may refer to a kind declared only by another plugin.
 */
function assertRelationEndsDeclared(plugins: RawPlugin[]): void {
  const declared = new Set(plugins.flatMap(({ nodes }) => nodes));
  for (const { plugin, relations } of plugins) {
    for (const { kind, from, to } of relations) {
      const unknownKind = [from, to].find((end) => !declared.has(end));
      if (unknownKind !== undefined) {
        throw new Error(
          `Relation "${kind}" in "${plugin}" references undeclared node kind "${unknownKind}".`,
        );
      }
    }
  }
}

export default defineLoader({
  async load(): Promise<PluginGraphDocument> {
    // Pin one commit so a concurrent push cannot mix manifest versions.
    const sha = await getLatestCommitSha();
    const paths = await listManifestPaths(sha);
    const plugins = await Promise.all(paths.map((path) => fetchPlugin(sha, path)));

    assertRelationEndsDeclared(plugins);
    return { plugins };
  },
});
