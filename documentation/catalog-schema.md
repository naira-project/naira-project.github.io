<script setup>
import SchemaExplorer from "../.vitepress/theme/components/schema-explorer/SchemaExplorer.vue";
</script>

# Catalog Schema

The catalog stores what plugins discover as a graph of **nodes** connected by **relations**. This page shows the shape of that graph: which kinds of nodes and relations each plugin can emit. It does not show actual catalog data.

<SchemaExplorer />

## Reading the graph

- **Box = node kind.** A node in the catalog is identified by its `kind` and `path`. The graph shows kinds only, for example `model` or `deployment`, not individual instances.
- **Arrow = relation kind.** It points from the `from` kind to the `to` kind, and the label is the relation `kind`, for example `deployment` → `uses_model` → `model`.
- **Relation highlight.** Click a relation label (for example `source_from`) to highlight that edge and its two endpoint node kinds. Every other edge with the same relation kind elsewhere in the graph is also highlighted.
- **Badges = contributing plugins.** Each node carries short plugin codes. Hover a badge for the plugin name, or open *Plugin code legend* in the side panel.
- **Shared kinds.** Several plugins can emit the same node or relation, and the catalog merges their data. That is why kinds like `model` and `deployment` show several badges. Click a node to see who contributes it.

## Data source

The graph is built from the `naira-plugin.yaml` manifests in [`naira-project/community-plugins`](https://github.com/naira-project/community-plugins/tree/main/plugins) (`plugins/io.github.naira-project.*`), and is fetched when this site is built. Each manifest declares the node kinds and relations it collects under `spec.collects`. To add a plugin or a kind, add or update a manifest in that repository.

## Related sources

- [Plugin authoring and catalog claim semantics](https://github.com/naira-project/naira/blob/main/docs/plugin-authoring.md)
