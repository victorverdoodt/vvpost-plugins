# VVPost Plugins

The community plugin index for [VVPost](https://github.com/victorverdoodt/vvpost-community).

Authors keep each plugin in their own repository. This repository only lists them: one JSON file per plugin,
with every version pinned to a commit. When an entry is approved and merged, it shows up in the
**Extensions and Plugins** tab of VVPost within minutes. VVPost fetches the pinned commit, builds the plugin
itself with a recipe it knows (never a command from the author) and only installs it if the result has the
SHA-256 the index announces.

[Português](README.pt-BR.md) · [Submitting a plugin](CONTRIBUTING.md)

## Layout

| Path | What it is |
| --- | --- |
| `plugins/<id>.json` | The plugin and its versions ([`plugin-index-entry.json`](https://github.com/victorverdoodt/vvpost-community/blob/main/packages/schemas/schemas/plugin-index-entry.json) schema) |
| `owners/<id>.json` | The GitHub logins allowed to propose new versions of the plugin |
| `signatures/<id>/<version>.sig.json` | The author's Ed25519 signature of the built plugin, when the entry has a `publicKey` |
| `revoked.json` | Versions revoked for security reasons: VVPost turns them off where they are installed |
| `reserved.json` | Id prefixes nobody can register |
| `scripts/` | The checks the CI runs and the script that builds `index.json` |

## How a plugin gets in

1. The author publishes the plugin in their own repository and runs `vvpost plugin build . --key <key>`, which
   builds it the way VVPost will and prints the version for the entry, with the commit and the `artifactSha256`.
2. The author opens a pull request here with `plugins/<id>.json`, `owners/<id>.json` and the signature.
3. The **Validate** workflow fetches each new version's commit, builds it and checks the hash, the manifest,
   the permissions and the signature against the entry (`vvpost plugin check-entry`).
4. A maintainer reviews the first submission of a plugin and any version that asks for more permissions. A new
   version from a listed owner, signed by the same key and with no new permissions, is merged automatically
   once the checks pass.
5. On merge, **Publish** builds `index.json` and publishes it on GitHub Pages.

## Trust

Review lowers the risk; it does not remove it. Each plugin runs in VVPost's process sandbox with only the
network it declares, and the install preview shows what it asks for. See the
[trust model](https://github.com/victorverdoodt/vvpost-community/blob/main/docs/plugins.md#trust-model).

To report a malicious or vulnerable plugin, open an issue with the `security` label, or follow
[SECURITY.md](https://github.com/victorverdoodt/vvpost-community/blob/main/SECURITY.md) for anything sensitive.
