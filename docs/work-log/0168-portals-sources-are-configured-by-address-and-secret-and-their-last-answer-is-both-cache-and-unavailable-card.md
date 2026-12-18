# 0168. Portál's sources are configured by address and secret, and their last answer is both the cache and the unavailable card

- Date: 2026-12-18
- Issues: #1504

## Context

Portál's dashboard asks each source what waits for the signed-in address
([apps/portal/docs/architecture.md § Sources](../../apps/portal/docs/architecture.md#sources)). The
issue asked for sources "configured, not coded per app", a cache of minutes for a sheet that
answers in seconds, and product decision 14: a source that fails keeps its card where it stood, as
unavailable. A progress card (Publikace's issue, #1505) needs "9 z 14", which the contract's
`{ kind, count, oldestAt?, dueOn?, href }` could not carry.

## Outcome

- **The plumbing is configuration, the words are code.** A source is on when `SOURCE_URL_<NAME>`
  and `SOURCE_SECRET_<NAME>` are set. What its cards are called, their band, its place in the fixed
  order, its freshness and whether it is slow are a catalogue in `apps/portal/app/sources/catalogue.ts`,
  which holds Publikace alone; each source joins it in the issue that makes it answer.
- **One stored last answer per source and address** (`source_answers`) is the cache, the card shown
  while a fresh answer is late, and the unavailable card when the last attempt failed.
- **The page never waits long**: half a second at most for an app in the process, never for a slow
  (sheet) source; a late answer is kept for the next view, which shows the kept one with its age. A
  transport failure or a refusal pauses the source for a minute; an answer outside the contract
  fails that address alone.
- **The contract gains `total`** on a progress kind, from `count` to 9 999.
- **The envelope's verifier and the capped body reader moved into `packages/server-kit`**, since the
  fake source and #1505 verify Portál's signature, and Účty switched to them.

## What follows

A new source is a catalogue entry (its words through `/ask-copy`) plus its pair of variables; its
owner answers the contract. The client follows no redirect and reports one as a refusal, so an
Apps Script source, whose `/exec` always redirects, and whose links lead to another origin than
its script, needs the contract weighed in its own issue first, as does a card
that needs a status row such as `11a`'s, is a contract change to weigh in its own issue. Reasons to
revisit: a source needing a per-person freshness, or the stored answers' 30 days proving too long.

## Turned down

- **Every source of the design in the catalogue now** — their kinds and Czech would be guesses, and
  the copywriter would word cards nobody can see.
- **A source defined wholly in configuration** (its words and order too) — the Czech would bypass the
  copywriter, and the schema could not know which kinds a source may give.
- **One wait of half a second for every source and a pause for every failure** — a sheet would hold
  every page, and one person's bad answer would hide the source from everybody.
- **`total` from 1** — an issue with no articles yet would be dropped and reported on every view.
