# Contributing

## Build and run

You need Node.js 22 (see `.nvmrc`).

```bash
npm install
npm run build        # or: npm run watch
```

Press F5 in VS Code to start an Extension Development Host, then open a file from `test/fixtures/`.

## Checks

```bash
npm run typecheck
npm test                              # unit tests (node:test)
npm run package                       # production build + .vsix
node scripts/make-notices.mjs --check # after a build: THIRD-PARTY-NOTICES.md matches the bundled packages
```

When you add or update a runtime dependency, run `npm run build` and then `node scripts/make-notices.mjs` to refresh the notices.

## Sample files

- `test/fixtures/*.eml`: written by hand, except `team-update.eml` (`python3 scripts/make-demo-email.py test/fixtures/team-update.eml`).
- `test/fixtures/*.msg`: `node scripts/make-msg-fixtures.mjs`, checked with `node scripts/check-msg-fixtures.mjs`.

Please use made-up people and `example.com` addresses only; never commit real emails.

## Icon

`media/logo.png` is drawn by `python3 scripts/make-icon.py design/zion-mark.png media/logo.png`; `design/zion-mark.png` is the Zion mark.

## Releases

Bump `version` in `package.json`, update `changelog.md`, then push a tag `vX.Y.Z`. The Release workflow builds the `.vsix`, waits for approval in the `release` environment, publishes to the VS Code Marketplace and Open VSX (both by trusted publishing, so no token is stored), and creates the GitHub release.
