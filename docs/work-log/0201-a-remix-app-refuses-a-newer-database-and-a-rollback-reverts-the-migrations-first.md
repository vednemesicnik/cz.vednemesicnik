# 0201. A Remix app refuses a newer database, and a rollback reverts the migrations first

- Date: 2026-12-24
- Issues: #1740

## Context

[0090](0090-semver-versions-are-milestones-and-unreleased-work-reaches-dev-behind-a-gate.md) splits every schema
change into expand and contract, so that the previous image still runs after a rollback. That holds for the web. A
Remix app's `migrateDatabase()` refuses a database that holds a migration its image does not know, even one that only
adds, so the previous image answers 503 for that app. Nothing said so, and no document had the steps of a rollback.
The refusal is Remix's own; nobody had chosen it.

Seven releases from 20 to 24 December 2026 carried a migration of a Remix app, so what the previous image would have
done over each was read from the code:

- **Six would have worked**, one of them with an error on a rare write.
- **#1618 would not, and part of it silently.** It rebuilt Žádosti's `requests` with a `kind` of another meaning. The
  older code would have gone on writing its own values, which the new `CHECK` lets through, and after the next deploy
  no queue would have listed those requests: nobody answers them, and a verified request that nobody decides is never
  deleted.

## Outcome

- **The kit keeps refusing**, now on purpose: `packages/server-kit/database.server.test.ts` holds it, so an upgrade of
  `remix` cannot change it unnoticed. An app that is down is noticed; an app that files requests where nobody looks is
  not.
- **A rollback reverts the release's migrations, then deploys the previous image.** The steps are in
  [\_deploy-to-fly.md](../_deploy-to-fly.md) § Rolling back.
- **The command names the first migration, `--to`, and never counts them, `--step`.** Run by mistake on the older image,
  `--step 2` reverts the two newest migrations that image knows, with their data; `--to` is refused there.
- **The release PR carries the command and what it deletes**, in a **Rollback** section, written before the merge and
  not during an outage. A hotfix PR has it too.
- **The `-pre-migration` backup is for a migration that dropped or rewrote data.** Otherwise it costs more than the
  revert: every write in the app since the deploy, and Žádosti's holds no donation request and no enrolment.

## What follows

- A `down.sql` is written to be run in production, not only for a developer's database.
- A rollback deletes what was written into what the release added, so a hotfix comes first where the apps still run.
- **A web migration that fails stops all five apps, on the previous image too**, since the entrypoint runs it before the
  host. The way out needs a machine with its entrypoint replaced.
- The commands were tried on scratch databases only. No release has been rolled back on the machine this way yet.
- **Reason to revisit**: a rollback that has to keep what was written since the release. The option to build then is the
  variable below.

## Turned down

- **Starting when every unknown migration came after all the image knows.** One step and nothing lost, as the web does,
  but #1618 shows what it lets through. A marker in such a migration's name, or a line in the PR, protects only when
  its author thinks of it.
- **A variable that names the newest migration an older image may start over.** Still closed by default and nothing
  lost, but it is a variable in four apps, with its documents and tests, for a case that has not happened.
- **Running the previous release's tests over the new migrations in CI.** It would find a case such as #1618 before the
  merge, but a rollback reverts the migrations anyway, so nothing would hang on the answer.
