# 0179. A kept group answer is asked again ahead of its end, and no app keeps a second copy of it

- Date: 2026-12-21
- Issues: #1601, #1123, #1299, #1500, #1586

## Context

`SCRIPT__Auth__Group_Membership` takes about 1.5 s a question (#1105). Publikace has asked it in the
background since #1123, so whoever keeps working there never waits. The server kit's store
(`packages/server-kit/sign-in/group-answers.server.ts`, from log 0160) had one threshold, so Portál
and Žádosti, which ask on every page, made everybody wait every 10 minutes. Schůzky kept its answer
in the session (log 0125).

## Outcome

- **The store has Publikace's two thresholds**: a yes or a no is trusted 10 minutes and asked again
  in the background from 5 on; only a request that finds an older one waits. An answer is dated by
  when it was asked, so the bound on stale access stays 10 minutes.
- **A "don't know" never replaces a yes or a no that still holds.** The background asks again a
  minute later at the earliest.
- **Schůzky reads the store and keeps nothing in the session.** The first yes decides, so a group
  that does not answer never holds up a member of another. A sign-in still asks the service
  (`renew`), as Settings and the manual promise.
- **Publikace keeps its own decision** and takes only the constants. Its session holds one decision
  over the named accounts, the groups and the proofreaders' address, with the moment it was asked.
- **An app whose check writes into its database waits for the questions under way before closing it**,
  three seconds at most (`settleBeforeClosing()`): Schůzky and Publikace record a group's name with
  its answer.

## What follows

One answer has one keeper: a second copy, in a session or elsewhere, adds its time to the store's
and the bound grows to 20 minutes. An app that must keep one keeps the moment it was asked. Whoever
works all the time costs up to twice the questions. A restart forgets every answer, and the first
page after it waits. A group the script cannot answer about still makes a page wait once a minute; a
reason to revisit would be a page that feels it.

## Turned down

- **Schůzky's session over the store**: up to 20 minutes for somebody dropped from a group.
- **The two thresholds in Schůzky's session**: Publikace's machinery a second time, for an answer the
  store already keeps.
- **Publikace's decision read through the store.** It would remove its own re-checks, but changes how
  every page of the app decides access, for no wait saved.
- **The answers in the database**: one machine and one process (log 0160).
