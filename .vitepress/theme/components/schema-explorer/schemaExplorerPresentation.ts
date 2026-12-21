type PluginPresentation = {
  short?: string;
  group?: string;
};

const pluginGroupLabels: Record<string, string> = {
  software: "Software",
  models: "Models & inference",
  data: "Data catalog",
  mcp: "MCP integrations",
  governance: "Governance",
};

// Keys are plugin IDs: the community-plugins `metadata.name` without the
// `io.github.naira-project.` prefix.
export const pluginPresentation: Record<string, PluginPresentation> = {
  bedrock: { short: "BED", group: "models" },
  "depl-calls-svc": { short: "DCS", group: "software" },
  "depl-uses-litellm": { short: "DUL", group: "software" },
  "depl-uses-thalamus": { short: "DUT", group: "software" },
  fluxcd: { short: "FLX", group: "software" },
  github: { short: "GHB", group: "software" },
  litellm: { short: "LIT", group: "models" },
  "mcp-servers": { short: "MCP", group: "mcp" },
  mlflow: { short: "MLF", group: "models" },
  "openai-api-models": { short: "OAI", group: "models" },
  openmetadata: { short: "OMD", group: "data" },
  "tech-radar": { short: "TCR", group: "governance" },
  thalamus: { short: "THA", group: "models" },
};

export function pluginGroupLabel(group: string) {
  return pluginGroupLabels[group] ?? "Other plugins";
}

export const FALLBACK_GROUP = "other";
