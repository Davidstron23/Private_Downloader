# 2. SheetJS from its own CDN

- Status: accepted
- Date: 2026-12-07

## Context

The frontend reads CSV and Excel link lists with SheetJS (`xlsx`). The last version on npm, 0.18.5, has two known vulnerabilities (prototype pollution and ReDoS) that `pnpm audit` reports. SheetJS stopped publishing to npm; fixed versions are only distributed from `cdn.sheetjs.com`.

## Decision

Install `xlsx` from the SheetJS CDN tarball (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`) instead of switching libraries. The API is the same, so no code changes, and `.csv`, `.xlsx` and `.xls` stay supported. `read-excel-file` was the alternative, but it doesn't read `.xls` and would mean rewriting the parser.

## Consequences

- The two audit warnings are gone.
- Dependabot and `pnpm outdated` don't track URL dependencies. Updates are manual: check https://cdn.sheetjs.com for a new version and change the URL in `frontend/package.json`.
- The lockfile pins the tarball with an integrity hash, so a changed file on the CDN fails the install instead of slipping in.
