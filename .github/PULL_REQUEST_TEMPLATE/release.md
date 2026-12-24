<!-- Release PR: dev → main. See docs/_branching-model.md -->

## Summary

<!-- One line: the theme of this release. -->

## What ships

<!-- One bullet per shipped PR/change with #refs; group related PRs. -->
-

## Versions

<!-- One line per semver application this release gives a version, as `- <app>-vX.Y.Z`:
     the next patch, minor or major after its newest tag. The `release-version` check lists
     what each changed application would get, and blocks a missing or wrong one. Date-style
     applications (the web) are tagged by the merge day and need no line. See
     docs/_branching-model.md § Versions. -->

## Gates

<!-- Unreleased work hidden in production: the gates still on dev, and the ones this release
     adds or removes, per application. "None" when there are none. See
     docs/_branching-model.md § Unreleased work behind a gate. -->

## Deploy expectation

<!-- Does this release include a migration of any application's database
     (apps/web/prisma/migrations/** or apps/<app>/db/migrations/**)?
     - No migration  → the `Pre-migration database backup` step is SKIPPED.
     - Has migration → the backup step RUNS; call it out here. -->
No database migration in this release, so the `Pre-migration database backup` step
should be **skipped**.

## Rollback

<!-- Does this release bring a migration of a Remix app (apps/<app>/db/migrations/**)? Its previous
     image refuses the newer database until the migration is reverted. See
     docs/_deploy-to-fly.md § Rolling back.
     - No  → keep the line below. A migration of the web needs nothing here once it applied.
     - Yes → one block per app, for the first of its migrations by id:
       **<app>**: `remix db rollback --to <id>_<name>` reverts <every migration it takes>;
       lost with it: <what was written since into the tables and columns it drops, and the
       rows its down.sql deletes or leaves out of a table that stays>.
       Or, when a migration drops or rewrites data: restore the `-pre-migration` backup. -->
No migration of a Remix app: deploy the previous image.

## Merge method

**Merge commit** (per `docs/_branching-model.md`). Squashing a `dev → main`
release would permanently diverge the branches — do not squash.
