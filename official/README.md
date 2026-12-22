# Official plugins

[Português](README.pt-BR.md)

Plugins maintained by the VVPost team, with their code right here. They enter the index like community plugins,
with two differences: the code lives in this repository and each version is signed by the curator key (the same
one that signs `index.json`), with no entry pull request.

## Layout

```
official/<id>/
  vvpost-plugin.json   the manifest (id equal to the folder name)
  catalogo.json        optional: summary, categories, license, homepage
  README.md            optional: shown in the plugin details in VVPost (without it, the index generates one from the entry)
  package.json         optional: dependencies (with package-lock.json) and the test script
  ...                  the plugin code
```

- `id` in lowercase letters, digits and hyphens. The `vvpost-` prefix is reserved for the team.
- The catalog summary comes from `summary` in `catalogo.json` or, without it, from the manifest `description` (up to 200 characters).
- `categories`: up to 5 of `protocolo`, `no`, `documentacao`, `diagramas`, `banco-de-dados`, `ferramenta` (a program the agent runs, like Ghidra or Blender), `kit` (a domain kit built on tools), `midia` (audio, video and images), `agente` (an agent CLI for VVBuilder), `outro`. The default license is MIT.
- The build is VVPost's own (`vvpost plugin build`): the `none` recipe copies the tracked files; with a
  `package-lock.json`, the `npm` recipe installs production dependencies without running scripts. No custom build
  step: whatever the plugin loads must be committed.

## Releasing a version

1. Change the code and bump `version` in `vvpost-plugin.json` in the same pull request.
2. **Validate** builds the folder the way VVPost does, runs `npm test` (when present) and checks what goes into the index.
3. A pull request from a plugin owner (`owners/<id>.json`) is merged automatically; a new official plugin or another author needs a maintainer.
4. After the merge, **Official** builds the version from the `main` commit, signs it with the curator key, writes
   `plugins/<id>.json`, `signatures/<id>/<version>.sig.json` and, the first time, `owners/<id>.json`, then runs
   **Publish**. A few minutes later the version shows up in **Extensions and Plugins**, marked as official.

A code change without a `version` bump reaches no one: the index pins each version to a commit. `catalogo.json` is the exception: after the merge, **Official** carries a new summary, categories, license or homepage into the entry without a new version, since those fields are outside each version's signature.

Try it locally: `vvpost plugin build official/<id> --out /tmp/build` (with a clean tree it builds from the commit).

## Database drivers

The `vvpost-driver-*` folders are the database drivers VVPost downloads on demand. VVPost also pins each version by
the SHA-256 of its package (`packages/core/src/database/drivers.ts` in
[vvpost-community](https://github.com/victorverdoodt/vvpost-community)), so the files here must be the same as in
`drivers/<id>` there, where the tests run against real databases. A driver change bumps the version in both
repositories with the same files: the build here then has the hash pinned in VVPost. A newer version from this index
keeps serving queries in VVPost; an older one is replaced by the pinned version.
