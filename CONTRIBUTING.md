# Submitting a plugin

[Português](CONTRIBUTING.pt-BR.md)

You need the VVPost CLI (`vvpost`), a public repository with your plugin and, ideally, a signing key.

## The short way: `vvpost plugin submit`

With a signing key and the [GitHub CLI](https://cli.github.com) signed in, push your commit and run, in your
plugin repository:

```sh
vvpost plugin keygen --out ~/.vvpost/my-plugins.key   # once
vvpost plugin submit . --key ~/.vvpost/my-plugins.key
```

It builds the plugin from the commit the way VVPost does, signs it, writes the entry (or adds the version at the
end), `owners/<id>.json` the first time and the signature, and opens the pull request from your fork. The summary
comes from `description` in `vvpost-plugin.json` (or `--summary`) and the license from `package.json` (or
`--license`). `--dry-run` only shows the files; `--index-dir <checkout>` only writes them into a clone of this
repository. The steps below are what it does, for those who prefer to do it by hand.

## First submission

1. Create a signing key once and keep it out of the repository:

   ```sh
   vvpost plugin keygen --out ~/.vvpost/my-plugins.key
   ```

2. Commit the plugin and build it the way VVPost will build it from source:

   ```sh
   vvpost plugin build . --key ~/.vvpost/my-plugins.key
   ```

   It prints the `artifactSha256` and the version entry with the commit. Declare `"build": "npm"` in
   `vvpost-plugin.json` if the plugin has dependencies (they come from `package-lock.json`, without install
   scripts), and `"engines": { "vvpost": ">=0.6.0" }` if it needs a minimum VVPost version.

3. Fork this repository and add three files:

   - `plugins/<id>.json`: the entry, with the version that `build` printed
     ([schema](https://github.com/victorverdoodt/vvpost-community/blob/main/packages/schemas/schemas/plugin-index-entry.json));
   - `owners/<id>.json`: `{ "id": "<id>", "maintainers": ["<your GitHub login>"] }`;
   - `signatures/<id>/<version>.sig.json`: the `vvpost-build/vvpost-plugin.sig.json` file that `build` wrote.

   ```json
   {
     "$schema": "https://vvpost.dev/schemas/v1/plugin-index-entry.json",
     "id": "acme-greeter",
     "name": "Acme Greeter",
     "summary": "Greetings over the Acme protocol",
     "author": { "name": "Acme", "github": "acme" },
     "repository": "https://github.com/acme/vvpost-plugin-greeter",
     "license": "Apache-2.0",
     "categories": ["protocolo"],
     "publicKey": "<the public key keygen printed>",
     "versions": [ { "version": "1.0.0", "commit": "<40 characters>", "build": "none", "apiVersion": 1, "artifactSha256": "<sha256>", "contributes": { "adapters": ["acme"] } } ]
   }
   ```

4. Open the pull request. **Validate** builds each new version from its commit and compares everything with
   the entry. A maintainer reviews the first submission.

## New versions

Tag and commit in your repository, run `vvpost plugin build . --key ...` again, add the new version at the end
of `versions` and its signature, and open a pull request. It is merged automatically when:

- you are listed in `owners/<id>.json`;
- the key and the repository are the same;
- the new version asks for no network or credentials the previous one didn't;
- nothing else changed (published versions are immutable; use `"yanked": "<reason>"` to withdraw one).

Anything else waits for a maintainer, with the `precisa-revisao` label.

## Official plugins

Plugins maintained by the VVPost team live in [`official/`](official) with their code, and enter the index on their own after a merge (see [official/README.md](official/README.md)). An entry in `plugins/` that points at this repository must be one of them, and a community plugin does not become official through its entry.

## Rules

- The plugin must be open source (an OSI license) and buildable from the pinned commit alone.
- Ids starting with `vvpost-` are reserved. Ids too close to an existing one need review.
- Two plugins can't contribute the same node type, protocol, exporter, publisher or icon prefix.
- Don't ask for `"*"` network or `connectorCredentials` without saying why in the pull request.
