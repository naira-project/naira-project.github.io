import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineLoader } from "vitepress";
import { parse } from "yaml";
import type { PluginGraphDocument, RawPlugin } from "./theme/components/schema-explorer/types";

const REPO_URL = "https://github.com/naira-project/community-plugins.git";
// Only plugins in the naira-project namespace are shown, regardless of their tier.
const NAME_PREFIX = "io.github.naira-project.";

// VitePress generates the named `data` export for client imports of data loaders.
export declare const data: PluginGraphDocument;

const isString = (value: unknown) => typeof value === "string";

/** Converts a manifest into a graph entry. `spec.collects` is optional. */
function parseManifest(source: string, directory: string): RawPlugin {
  const { spec } = parse(source) ?? {};
  const label = spec?.displayName;
  const { nodes, relations } = spec?.collects ?? { nodes: [], relations: [] };

  if (!isString(label)) {
    throw new Error("spec.displayName must be a string.");
  }
  if (!Array.isArray(nodes) || !nodes.every(isString)) {
    throw new Error("spec.collects.nodes must be a list of strings.");
  }
  if (
    !Array.isArray(relations) ||
    !relations.every((r) => [r?.kind, r?.from, r?.to].every(isString))
  ) {
    throw new Error("spec.collects.relations must be a list of {kind, from, to}.");
  }

  return { plugin: directory.slice(NAME_PREFIX.length), label, nodes, relations };
}

function readPlugin(pluginsDir: string, directory: string): RawPlugin {
  try {
    const source = readFileSync(join(pluginsDir, directory, "naira-plugin.yaml"), "utf8");
    return parseManifest(source, directory);
  } catch (error) {
    const { message } = error as Error;
    throw new Error(`Invalid plugin ${directory}: ${message}`, { cause: error });
  }
}

/** Shallow-clones the repository into a temporary directory and reads all manifests. */
function readPlugins(): RawPlugin[] {
  const checkout = mkdtempSync(join(tmpdir(), "community-plugins-"));
  try {
    execFileSync("git", ["clone", "--quiet", "--depth=1", REPO_URL, checkout], { timeout: 60_000 });
    const pluginsDir = join(checkout, "plugins");
    const plugins = readdirSync(pluginsDir)
      .filter((directory) => directory.startsWith(NAME_PREFIX))
      .sort()
      .map((directory) => readPlugin(pluginsDir, directory));
    if (plugins.length === 0) {
      throw new Error(`No plugins found in ${REPO_URL}.`);
    }
    return plugins;
  } finally {
    rmSync(checkout, { recursive: true, force: true });
  }
}

/** A relation may use a node kind declared by another plugin, but not an unknown one. */
function assertRelationEndsDeclared(plugins: RawPlugin[]): void {
  const declared = new Set(plugins.flatMap(({ nodes }) => nodes));
  for (const { plugin, relations } of plugins) {
    for (const { kind, from, to } of relations) {
      const unknown = [from, to].find((end) => !declared.has(end));
      if (unknown !== undefined) {
        throw new Error(
          `Relation "${kind}" in "${plugin}" references undeclared node kind "${unknown}".`,
        );
      }
    }
  }
}

export default defineLoader({
  load(): PluginGraphDocument {
    const plugins = readPlugins();
    assertRelationEndsDeclared(plugins);
    return { plugins };
  },
});
