<!-- Default template, for feature/fix → dev. Hotfix → main: use --template hotfix.md.
     See docs/_branching-model.md -->

## Summary

<!-- One line: what this PR does. -->

## Changes

<!-- One bullet per notable change. -->

Closes #NNN

## Checks

<!-- Confirm before requesting review. -->
- [ ] `pnpm app:typecheck` passes
- [ ] `pnpm test` passes
- [ ] Prisma migration (`apps/web/prisma/migrations/**`): none / included — call it out

<!-- A PR that touches apps/publikace: tick what applies, delete what does not. -->
- [ ] `pnpm publikace:lint` and `pnpm publikace:format:check` pass. `oxfmt` formats Markdown,
      which the pre-commit hook does not glob, so run `pnpm publikace:format` after a docs change
- [ ] A PR that touches packages/ui: `pnpm ui:lint`, `ui:format:check`, `ui:typecheck` and
      `ui:test` pass, and Publikace's, Žádosti's, Schůzky's, Portál's, Úkoly's and
      Fakturace's typecheck and suite with them
- [ ] A PR that touches packages/server-kit: `pnpm server-kit:lint`, `server-kit:format:check`,
      `server-kit:typecheck` and `server-kit:test` pass, and Publikace's, Žádosti's, Schůzky's,
      Portál's, Úkoly's and Fakturace's typecheck and suite with them
- [ ] A PR that touches apps/zadosti: `pnpm zadosti:lint` and `pnpm zadosti:format:check` pass; run
      `pnpm zadosti:format` after a docs change, for the same reason
- [ ] A PR that touches apps/schuzky: `pnpm schuzky:lint` and `pnpm schuzky:format:check` pass;
      run `pnpm schuzky:format` after a docs change, for the same reason
- [ ] A PR that touches apps/portal: `pnpm portal:lint` and `pnpm portal:format:check` pass;
      run `pnpm portal:format` after a docs change, for the same reason
- [ ] A PR that touches apps/ukoly: `pnpm ukoly:lint` and `pnpm ukoly:format:check` pass;
      run `pnpm ukoly:format` after a docs change, for the same reason
- [ ] A PR that touches apps/fakturace: `pnpm fakturace:lint` and `pnpm fakturace:format:check` pass;
      run `pnpm fakturace:format` after a docs change, for the same reason
- [ ] Publikace's database stays the source of truth: nothing is read back from the Registr or
      an Evidence sheet, a change reaches them only through the record queue after the database,
      and a change to the API the other apps call is versioned
- [ ] A screen that changed matches its drawing in the design canvas (file and anchor, e.g.
      `12b`), or the PR says why it departs from it

## Merge method

**Squash** (per `docs/_branching-model.md`).
