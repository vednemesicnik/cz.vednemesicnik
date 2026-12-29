# 0242. Every action in a workflow is pinned to a commit, GitHub's own too

- Date: 2026-12-29
- Issues: #1988

## Context

The workflows named their actions by a tag, and whoever controls an action's repository can move its
tag to other code. `deploy.yml`, `backup.yml`, `backup-nightly.yml` and `backup-guard-drill.yml` run
such an action in a job that holds a Fly token. The security review of #1987 found it.

Dependabot understands an action pinned to a commit, with conditions. It rewrites the comment behind
the commit only when the comment ends in a version whose tag is on that commit, and it offers every
patch release, where a tag such as `v7` moved by itself and only a major was an update.

## Outcome

- **Every action is pinned to the full SHA of its commit**, `actions/*` included, with the whole version
  alone in the comment behind it: `# v7.0.1`. Any other remark stands on a line above the step.
- **`server/pinned-actions.test.ts` holds it**, and a change anywhere in `.github/` runs it.
- **Dependabot brings the minor and patch releases of the actions in one monthly PR**, as it does for
  npm. Eight actions one by one would pass its limit of five open PRs, and each would run all of CI.

## What follows

- A new action is pinned from its own repository, an annotated tag followed to its commit:
  `gh api repos/<owner>/<repository>/commits/<tag> --jq .sha`.
- The pin covers the action's code, not what the action downloads. `setup-flyctl` still installs the
  newest `flyctl` on every run.

## Turned down

- **Pinning third-party actions only**: `actions/checkout` runs in the same jobs, and a rule without an
  exception is one a test can hold.
- **GitHub's setting that requires pinned actions**: it would have refused every run on `main` until the
  release that carries the pins, and it does not look at the comment.
- **Pinning the version of `flyctl`** in the same change: Dependabot does not follow an action's input, so
  somebody would have to raise it by hand.
