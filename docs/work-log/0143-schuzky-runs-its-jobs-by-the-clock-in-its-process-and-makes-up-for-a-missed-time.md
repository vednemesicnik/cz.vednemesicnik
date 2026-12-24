# 0143. Schůzky runs its jobs by the clock in its process and makes up for a missed time

- Date: 2026-12-14
- Later: 0192, 0195
- Issues: #1301

## Context

Schůzky promised deletions nothing carried out. Publikace records and shows its jobs, but Apps Script
runs them; Účty runs periodic functions in its process, counted from its start, with no record.
Schůzky needs both: jobs at a time of day, in the app, that its administrators can see.

## Outcome

- **The app runs its own jobs.** Every minute it starts those whose Prague time has come since their
  last scheduled run. There is no Apps Script trigger and no library.
- **A missed time is made up for at the next start, once.** A deploy or a stop of the machine at 3:00
  costs an hour, not a night. A job that never ran waits for its first time.
- **An interrupted run is not repeated** before the job's next time: the app cannot tell how far it got.
- **The record is kept 30 days**, as long as the page shows it, since it names who started a job by
  hand.
- **What the apps share moved.** The record, the states and the sentences are in
  `packages/server-kit/jobs/`, the screens in `packages/ui`. Each app keeps its list of jobs, their
  times and their words.

## What follows

- A new job is an entry of `JOBS` and a function in `job-work.server.ts` (#1360).
- A job that sends e-mails has to bear being made up for late in the day and being cut off halfway;
  #1360 settles what a late reminder means.
- It holds while the app runs in one process: two of them would each start every job.
- Publikace's jobs stay in Apps Script, so the shared schedule knows its windows as well as exact times.
- The current state is in [architecture.md](../../apps/schuzky/docs/architecture.md) § Background jobs.

## Turned down

- **Intervals counted from the process's start**, as in Účty: a job would move with every deploy, and
  the page could not say when it runs next.
- **Apps Script triggers calling the app**, as Publikace's: another project and its secrets for work
  that touches only the app's database.
- **Skipping a missed time**: simpler, but a machine down at night would keep expired data another day,
  and the page would show _Neběží_ for no fault.
