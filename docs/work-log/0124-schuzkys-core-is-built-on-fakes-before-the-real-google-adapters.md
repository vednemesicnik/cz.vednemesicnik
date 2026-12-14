# 0124. Schůzky's core is built on fakes before the real Google adapters

- Date: 2026-12-09
- Later: 0148
- Issues: #1303, #1298, #1299

## Context

The epic #1303 first put #1298 at the head of the build: whether `schuzky.app@`, an account
without admin rights, can search groups and list their members through the Cloud Identity Groups
API (review finding A-02, question 9 of
[review-2026-11-23.md](../../apps/schuzky/docs/review-2026-11-23.md)). Answering it needs the
production Workspace set up, the app account created and its OAuth client consented, all steps
only the user can take, so nothing of the app could be built until they were done.

## Outcome

**The app is built locally first, the world after it.** Every call out of Schůzky (the sign-in,
the membership script, the directory, free/busy, the calendar, the mail line, Účty) goes through an
interface of Schůzky's own with a fake behind it, in the suite and on the fake app's `/_fake`, so
the core (#1299, #1350–#1360) is built and tested without a Workspace step. The real adapters and
the production setup come last; #1298 moves there. Its answer changes only the directory's
adapter: if a non-admin cannot read groups, the fallback script under `admin@` stands behind the
same interface.

## What follows

An issue that makes the app call something new adds its fake and its switches on `/_fake` in the
same change ([apps/schuzky/AGENTS.md](../../apps/schuzky/AGENTS.md) § Seeing a change). The fakes
answer what the real services are documented to answer, so an adapter that turns out to answer
otherwise is a reason to revisit the interface, not the core.

## Turned down

- **#1298 first**, as planned on 5 Dec 2026: it held the whole build up on steps outside the
  repository, for a question that decides one adapter.
