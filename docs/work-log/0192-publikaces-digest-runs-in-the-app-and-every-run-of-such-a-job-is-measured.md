# 0192. Publikace's digest runs in the app, and every run of such a job is measured

- Date: 2026-12-23
- Issues: #1596, epic #1595, #1733

## Context

`SCRIPT__Publication__Proofreading_Digest` only called the app once a day; the app built the digest
and sent it. The script was there because the app had no clock. Schůzky has had one since log 0143,
and the yearly question of #1733 needs the same in Publikace. Whether the epic's heavier jobs may
share the process with everybody's requests was a guess.

## Outcome

- **The digest is a job of the app, at 7:00 sharp.** The window 7:00–8:00 was Apps Script's, which
  picks the minute itself.
- **Schůzky's runner is the server kit's** (`jobs/job-runner.server.ts`). An app keeps its list of
  jobs, their words and their work.
- **A missed time can have a limit** (`madeUpWithin`). The digest's is five hours: at 12:00 it waits
  for the next morning and the job counts as stopped at once. Schůzky's jobs have none.
- **Every run is measured in production** against a quiet window just before it, and one over the
  limits is reported to Sentry. The figures are in `job_runs.measurement`.
- **The window is as long as the job's last run**, 5 to 60 seconds. #1596 asked for one as long as the
  run it precedes, whose length nobody knows yet. A job started by hand waits for it too.
- **The digest's record is kept 30 days**, as Schůzky's is.

## What follows

- The jobs of #1597 and #1598 become entries of `APP_JOBS` and are measured as they are. Their
  figures decide whether the epic needs a separate worker; the digest's only show that measuring works.
- Log 0095 (a request that a claim redeems) holds for the jobs still in Apps Script alone.
- A job here has to bear being cut off halfway: the host waits a few seconds at shutdown, no longer.
- It holds while the app runs in one process, as log 0143 says.
- The current state is in [architecture.md](../../apps/publikace/docs/architecture.md)
  § Background work.

## Turned down

- **A copy of the runner in Publikace**: two clocks to mend for one mistake.
- **Making up for the digest without a limit**: a digest at 18:00 announces a morning that is over,
  and the next one is a few hours away.
- **A release gate**: the script's path goes away with the same deploy, so behind a gate either both
  or nobody would send the digest.
- **Measuring all the time**: it wakes the processor all day for figures of a few seconds.
- **The quiet window after the run**: the memory the run left to clean up would make the quiet look
  worse and the run better than they are.
