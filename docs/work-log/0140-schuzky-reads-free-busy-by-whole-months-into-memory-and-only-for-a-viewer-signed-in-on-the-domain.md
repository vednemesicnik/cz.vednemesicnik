# 0140. Schůzky reads free/busy by whole months into memory, and only for a viewer signed in on the domain

- Date: 2026-12-13
- Issues: #1412, part of #1358

## Context

Until a member votes, a meeting's page shows what their calendar says of each proposed date. Google
answers for at most 50 calendars a call, a meeting has up to 60 invitees, and the same page is opened
many times over the days of voting. Workspace shares free/busy inside the domain only, so the answer
must not reach a guest (review finding P-04), and the app promises to store none of it.

## Outcome

- **The unit is one person over one whole Prague month.** Another date or another length in that month
  asks nothing more, which is what picking dates (#1413) needs while the organiser moves them around.
- **It is kept in the process's memory for 10 minutes** and in no table, session or log.
- **A page waits 2 seconds for a calendar** and then draws _nevíme_. The call runs on, and a late
  answer takes the failure's place for the next page.
- **A calendar that did not answer is told apart from one that is not shared**, so the page can say
  that Google does not answer now. Why a calendar is not readable is not known and not guessed.
- **How the viewer came in decides, before the calendar is asked.** Only somebody signed in on the
  domain has estimates read for them. Whoever is not signed in is a guest there, also on a personal
  link to a member's row.
- **The estimate never joins the votes.** It is a separate argument of the overview, so no count and no
  leading date can read it.

## What follows

The reader (`apps/schuzky/app/calendar/free-busy.server.ts`) takes any addresses and times, so #1413
asks it the same way. Until the real adapter (#1300) the calendar answers _unavailable_ in production.
That adapter has to check that an unshared calendar comes back as an error of that calendar alone, and
to leave out what Google adds for a group's address: it expands the group into its members' calendars,
which nobody asked for. A second machine would keep a memory of its own, which costs calls and
breaks nothing. The current state is in
[architecture.md § Free/busy](../../apps/schuzky/docs/architecture.md#freebusy).

## Turned down

- **A table of busy times with an expiry** — it would outlive a crash, and the promise is that nothing
  of it is stored.
- **Asking for exactly the proposed dates** — fewer busy times in memory, but every changed date is a
  new call, and a page of the same meeting with another length misses the cache.
- **Reading for everybody and leaving the estimate out of a guest's page** — one forgotten branch would
  show it, and the guest would wait for a calendar they see nothing of.
- **Drawing the page first and filling the estimate in from the browser** — the cells would change
  under the reader, and the estimate would need an endpoint of its own to guard.
