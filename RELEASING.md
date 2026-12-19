# Releasing @scrokroad/node-red-scrokroad

`.github/workflows/publish.yml` publishes to npm with provenance on every `X.Y.Z` tag.

## One-time setup (owner)
1. Public GitHub repo `pcaarvalho/node-red-contrib-scrokroad`, this tree on `main`.
2. npm account `scrokroad` (the owner of `n8n-nodes-scrokroad`).
3. First publish (scoped name, `publishConfig.access: public`): Trusted Publishing needs the package to exist. Either add a granular `NPM_TOKEN` secret scoped to
   this package for 0.1.0 (then delete it), or follow npm's current guidance for a trusted publisher before the first publish.
4. npmjs.com → package → Settings → Trusted Publishers → GitHub Actions: owner `pcaarvalho`, repo
   `@scrokroad/node-red-scrokroad`, workflow `publish.yml`, environment blank. Remove `NPM_TOKEN` afterwards.
5. Node-RED Flow Library: https://flows.nodered.org/add/node → enter `@scrokroad/node-red-scrokroad` (needs a GitHub
   sign-in on flows.nodered.org). The library re-reads the package on each npm release.

## Each release
1. Bump `version` in package.json, add a CHANGELOG entry, commit, tag `X.Y.Z` (same as package.json), push the tag.
2. Check the npm page shows "Provenance" and the new version.

## Before every release
- `npm test` green; `npm pack --dry-run` lists only nodes/, lib/, examples/, README, LICENSE, CHANGELOG, package.json.
- Optional live check (one tiny paid call): `SCROKROAD_API_KEY=... node test/live.js`.
