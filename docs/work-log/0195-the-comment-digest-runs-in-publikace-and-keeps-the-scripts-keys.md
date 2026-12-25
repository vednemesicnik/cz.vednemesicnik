# 0195. The comment digest runs in Publikace and keeps the script's keys

- Date: 2026-12-23
- Issues: #1597, epic #1595
- Later: 0206

## Context

`SCRIPT__Publication__Article_Comments` read the open articles' Docs every three hours and mailed
their authors; the app handed it the articles and kept how far each was told of. It is the first job
of the epic that reads Google, and it reads whole documents. The issue took for granted that Google
gives suggestions no other way. Since 30 September 2026 the Docs API can list them on their own.

## Outcome

- **The digest is a job of the app, every three hours from 0:00 sharp**, with the same rules of what is
  new, the same e-mail and the same idempotency keys, so the change from the script to the app sends
  nothing twice.
- **The kit's schedule knows multiples from midnight** (`{ every: 3, unit: 'hour' }`), hours on
  Prague's clock and minutes in real time. The hourly windows of Apps Script's triggers are gone from
  it: a job there is known by the interval it reports.
- **Suggestions are still read from the whole document.** Google does not say that the IDs in its new
  list are those in the text, nor that the list has the suggestions of formatting. If they were not,
  every author would be told of every open suggestion again.
- **Articles joined by an author move together.** When one e-mail is not confirmed, no article that
  shares an author with it moves either. The script moved them one by one, so the next run put a
  co-author's e-mail together differently, under another key, and sent them the same news again. An
  address the Mailer refuses for its shape is the exception: it would hold them all until it is mended.
- **Nothing is claimed.** A job runs once at a time in one process, so `comment_digests.claim_key` and
  `claimed_at` have no use. The columns stay until the release is proven, for a return to the image
  before.

## What follows

- The print folder (#1598) and the consents (#1599) take the same schedule, every 6 hours and every 30
  minutes.
- The first weeks' `job_runs.measurement` of this job say whether reading documents may share the
  process. If it may not, the first lever is to leave out the Docs whose `modifiedTime` did not move,
  the second the list of suggestions on its own.
- A job that sends several e-mails about shared things has to move what they share together, or its
  keys do not hold.
- The current state is in [architecture.md](../../apps/publikace/docs/architecture.md)
  § Background work.

## Turned down

- **Writing after each batch of e-mails**: a run cut off in the middle would have moved some articles,
  and the next would put the rest together under other keys.
- **Leaving out the unchanged Docs now**: how soon `modifiedTime` follows a suggestion is nowhere
  written, and one missed is told of by nobody.
- **A release gate**: the script loses its paths with the same deploy, so behind a gate nobody would
  tell the authors.
