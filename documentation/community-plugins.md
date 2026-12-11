# Community Plugins

Plugins built outside the core team are listed in the [community-plugins](https://github.com/naira-project/community-plugins) repository. It is an index, not a code repository: each entry is a folder with a manifest that points to a plugin image in its owner's registry, plus a README, an icon and screenshots. The plugin's code, releases and support stay in the owner's repository.

The index follows [RFC-010](https://github.com/naira-project/architecture/blob/main/rfc/rfc-010-plugin-ecosystem.md).

:::warning
The index is in an alpha stage. The manifest schema is `naira.dev/v1alpha1` and will change while the plugin contract evolves. No verified or community plugins are listed yet.
:::

## Tiers

| Tier | Maintained by | Where |
| --- | --- | --- |
| Official | The Naira maintainers | [`plugins/cmd`](https://github.com/naira-project/naira/tree/main/plugins/cmd) in the main repository, shipped with the Helm chart. See [Plugins](/documentation/plugins). |
| Verified | A vendor or partner whose namespace ownership is proven | Listed in the index. The verification process is not defined yet. |
| Community | The contributor, best effort | Listed in the index. No guarantees from the Naira project. |

Listing a plugin is not an endorsement. The Naira project does not build, scan or support community plugin images. Review the declared permissions and the source before you install one.

## The manifest

Every entry has a `naira-plugin.yaml` that validates against the [JSON Schema](https://github.com/naira-project/community-plugins/blob/main/schema/naira-plugin.v1alpha1.schema.json). The fields that matter most when choosing a plugin:

- `spec.image`: the image, pinned by digest. Tags are not accepted.
- `spec.nairaApiVersions`: the range of Naira releases the plugin was tested against, for example `">=0.1.2 <0.2.0"`.
- `spec.collects`: the node and relation kinds the plugin writes.
- `spec.configuration.env`: every environment variable, marked as required or secret.
- `spec.permissions`: the Kubernetes rules (read verbs only) and the external systems the plugin calls.

The [template](https://github.com/naira-project/community-plugins/tree/main/template) shows a complete example.

## Using a community plugin

1. Pick a plugin from the [index](https://github.com/naira-project/community-plugins#plugin-index) and read its README, especially permissions and configuration.
2. Check that your Naira version is inside the plugin's `nairaApiVersions` range.
3. Add the plugin as an entry under `catalog.plugins` in the Helm chart values, with its image, port, schedule and environment. See [How plugins are configured](/documentation/plugins#how-plugins-are-configured).

:::info Known gap
The Helm chart prefixes every plugin image with one global registry (`image.registry`) and accepts tags, not digests. A community plugin hosted in another registry and pinned by digest cannot be configured without a chart change yet.
:::

## Publishing a plugin

Build and test the plugin first, following [Writing a Plugin](/documentation/plugin-authoring). Before you open a pull request in the index, the plugin must:

- have its source in a public repository with an OSI-approved license,
- be published to a public OCI registry and be pullable by digest,
- run as non-root (Naira runs plugins as uid 65532 with all capabilities dropped),
- only read, never change the system it connects to,
- emit stable, unique node IDs and reuse the existing node and relation kinds where they fit,
- have been run against a real Naira installation within the declared `nairaApiVersions`.

Then copy the template to `plugins/io.github.<login-or-org>.<plugin>/`, fill in the manifest and README, add an icon, a CODEOWNERS line and a row in the index table, and open a pull request titled `feat(plugins): add <name>`. The [contributing guide](https://github.com/naira-project/community-plugins/blob/main/CONTRIBUTING.md) has the full rules for naming, the manifest fields, review and updates.

A conformance kit that checks most of these points automatically is planned. Until it exists, reviewers check them by hand.

To ask for a plugin that does not exist yet, open a [plugin request](https://github.com/naira-project/community-plugins/issues/new/choose).
