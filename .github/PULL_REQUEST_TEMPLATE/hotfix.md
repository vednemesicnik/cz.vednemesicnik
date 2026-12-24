<!-- Hotfix PR: → main. Merging DEPLOYS TO PRODUCTION. See docs/_branching-model.md -->

## What broke

<!-- One line: the production problem this fixes. -->

## Fix

<!-- What the fix does. -->

## Deploy expectation

<!-- Does this hotfix include a migration of any application's database
     (apps/web/prisma/migrations/** or apps/<app>/db/migrations/**)?
     - No migration  → the `Pre-migration database backup` step is SKIPPED.
     - Has migration → the backup step RUNS; call it out here. -->
No database migration in this hotfix, so the `Pre-migration database backup` step
should be **skipped**.

## Rollback

<!-- Does the deploy of this hotfix apply a migration of a Remix app (apps/<app>/db/migrations/**)?
     One it brings, or one of a release that was rolled back and that it still carries: copy that
     release's section then, and run `pnpm db:backup` right before the merge. The previous image
     refuses the newer database until the migration is reverted. See
     docs/_deploy-to-fly.md § Rolling back.
     - No  → keep the line below. A migration of the web needs nothing here once it applied.
     - Yes → one block per app, for the first of its migrations by id:
       **<app>**: `remix db rollback --to <id>_<name>` reverts <every migration it takes>;
       lost with it: <what was written since into the tables and columns it drops, and the
       rows its down.sql deletes or leaves out of a table that stays>.
       Or, when a migration drops or rewrites data: restore the `-pre-migration` backup. -->
No migration of a Remix app: deploy the previous image.

## After merge

The push to `main` triggers `sync-dev.yml`, which opens a back-merge PR `main → dev`.
Merge it (merge commit) to carry the fix into `dev`. `release.yml` tags each application the
fix changed: a semver application gets its next patch once it has a tag (a hotfix never
gives a first version), the web the day's date.

## Merge method

**Squash** (per `docs/_branching-model.md`).
