---
name: release-pr
description: Cut a release — open the `dev → main` PR with the release template, say what ships and what the deploy will do, merge it with a merge commit on the user's explicit yes, then watch the deploy and merge the back-merge. Use when `dev` is to go to production.
argument-hint: <theme>
---

# Release PR

Cutting a release means opening a `dev → main` PR. `main` is the only deploy source,
so this PR is the moment production changes. See `docs/_branching-model.md` for the
full branching model; this reference is the agent checklist.

**Session view.** In the Claude desktop app, set this session's transcript view to `normal`
(`mcp__ccd_view__set_transcript_view`): the work here is many tool calls, and the user reads the
result. Then rename the session (`self`, `mcp__ccd_session_mgmt__set_session_title`) to
`Release <YYYY-MM-DD>`. Both tools may be deferred: load them through ToolSearch. Where they do
not exist (the CLI, a cloud session), skip this.

## Create the PR

Use the named, opt-in template — it fills the **body** only, so set the title yourself:

```bash
gh pr create --base main --head dev --template release.md \
  --title "release: $(date +%F) — <theme>" \
  --assignee @me --label <app>,<app> [--milestone "<app>-vX.0.0"]
```

- **The sidebar**: the user as assignee; a label for every application whose folder the release
  changes (`git diff --name-only origin/main..origin/dev -- apps packages`); and the milestone of the major the
  release names, if any. A PR holds one milestone, so a release naming two majors takes the
  first and names both under `## Versions`.
- Template: `.github/PULL_REQUEST_TEMPLATE/release.md`. It is a **named opt-in**
  template that overrides the default when passed with `--template`. GitHub prefills the
  default template (`.github/pull_request_template.md`, for feature/fix → `dev`) on every
  manually opened PR; `release.md` and `hotfix.md` are the named opt-in overrides. Keep
  `release.md` named — never rename it to the repo-root default.
- Title convention: `release: <date> — <theme>` (e.g.
  `release: 2026-07-18 — admin tables & lists rollout`).

## Fill in the body

- **What ships** — one bullet per shipped PR/change with `#refs`; group related PRs.
- **Versions** — one line `- <app>-vX.Y.Z` per semver application whose folder the release
  changes: the next patch, minor or major after its newest tag (`git tag --list 'publikace-v*'`).
  The web is tagged by date and needs no line. Once the PR is open, read the
  `release-version` check's summary: it lists the tag every changed application will get, and
  fails on a missing or wrong version. Fix the body, never the check. Only a major has a
  milestone ([docs/\_workflow-skills.md](../../../docs/_workflow-skills.md) § Planning a
  version); it is named only once the milestone has no open issue left
  (`gh issue list --milestone "<title>" --state open`), the one that turns its work on included;
  one still open either leaves it, when its work is no longer part of the major, or the major
  waits. A release that carries only gated work gives the application the next patch.
- **Gates** — for each application whose **Release gate** (its `AGENTS.md` § For the workflow
  skills) names a helper, list the gates still in place on `dev`
  (`git grep -n "<helper>" origin/dev -- apps/<app>/`) and the ones this release adds or removes
  (`git log --oneline -G "<helper>" origin/main..origin/dev -- apps/<app>/`), so the body says
  what production will show and what stays hidden
  ([docs/\_branching-model.md](../../../docs/_branching-model.md) § Unreleased work behind a
  gate).
- **Deploy expectation** — does the release include a migration of any application's database,
  the web's or a Remix app's (`git diff --name-only origin/main..origin/dev | grep migrations/`)?
  No migration → the `Pre-migration database backup` step is **skipped**. Has migration → the
  backup step **runs** and backs up every application's database; call it out.
  One release ships every application in the repository, so name each one it changes.
- **Rollback** — whenever the release brings a migration of a Remix app
  (`git diff --name-only --diff-filter=A origin/main...origin/dev -- 'apps/*/db/migrations/*/up.sql'`),
  its previous image does not start until the migration is reverted
  ([docs/\_deploy-to-fly.md](../../../docs/_deploy-to-fly.md) § Rolling back). For each such app
  write the command, `remix db rollback --to <id>_<name>` with the first of the release's
  migrations by id, and what goes with it, read from each `down.sql`: the tables and columns it
  drops, and the rows it deletes or leaves out of a table that stays (`DELETE`, a `WHERE` in the
  copy of a rebuild), in the words of what people wrote there. Two cases need more than the command:
  - a migration that drops or rewrites data, which its `down.sql` cannot bring back: say that the way
    back is the `-pre-migration` backup, and what that one loses;
  - an id that sorts before the app's newest migration on `main`
    (`git ls-tree --name-only origin/main apps/<app>/db/migrations/ | tail -1`): `--to` would take that
    one too, so name the release's migrations and point at § When the list holds more than the
    release's.

## Merge method — critical

Merge with a **merge commit**, never squash. Squashing `dev → main` rewrites the
commits and permanently diverges the two branches. (feature/fix → `dev` and
hotfix → `main` use squash; release and back-merge use merge commit.)

Both merges run `gh pr merge <n> --merge --admin`, and only once the checks are green.
The ruleset wants one approval, and `--admin` is the admin's bypass, which skips the checks
too ([docs/\_branching-model.md](../../../docs/_branching-model.md) § Merge methods).

## After the merge

The merge to `main` is production, so it needs the user's explicit words ("merge it"); a
question or a soft "probably fine" is not one.

1. **Watch the deploy** (`deploy.yml`): every check workflow runs again, then the backup step
   when migrations ship, `flyctl deploy` and the smoke tests on the Fly origin: the web's `/health`, Publikace's
   `/sign-in`, Žádosti's `/sign-in`, Schůzky's `/sign-in`, and Portál's and Úkoly's `/sign-in`
   and `/manual`. Never
   start a manual backup over `fly ssh`; the pipeline takes it.
2. **Check production lightly**: the pages, sign-in, images and PDFs from the stores, the
   console. A probe stays small (no large uploads against production).
3. **Check the tags.** `release.yml` tags the merge commit for each changed application and
   publishes its Release: `gh release list --limit 5` shows them next to the run's summary. A
   failed or cancelled run is re-run from the Actions page
   ([docs/\_branching-model.md](../../../docs/_branching-model.md) § Versions). Close the
   milestone of each major the release named, looked up by its title:
   `gh api 'repos/{owner}/{repo}/milestones?state=open' --jq '.[] | select(.title == "<title>") | .number'`,
   then `gh api -X PATCH repos/{owner}/{repo}/milestones/<number> -f state=closed`.
4. **Merge the back-merge.** `sync-dev.yml` opens `chore: back-merge main into dev`. Once its
   checks are green, merge it with a merge commit in the same turn, then confirm that `main`
   still exists (`git ls-remote --heads origin main`) and that `dev` is not behind it. The
   release is not done while the back-merge is open.
