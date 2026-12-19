# 0169. Publikace answers Portál by its own editor-in-chief rule, and an answer it is unsure of is an empty list

- Date: 2026-12-18
- Later: 0170, 0172
- Issues: #1505

## Context

Portál asks Publikace what waits for an address (`POST /api/v1/portal/waiting`, log 0168), and the
issue asked for one progress card to the editors-in-chief, "in the process, without calling
Google". Publikace's editors-in-chief are named accounts in Přístup _or members of a listed group_,
and only `SCRIPT__Auth__Group_Membership` knows a group's members. Portál pauses a source for every
address for a minute on any answer that is not 2xx. Portál already kept the membership service's
answers in the process (log 0160), the first app beside a sign-in to need them.

## Outcome

- **Publikace decides by its own rule.** A named account on the domain is an editor-in-chief from
  the database alone; anybody else is asked of the membership service for every listed group, the
  call Publikace makes for the person's own requests. Only the group path leaves the process.
- **An answer Publikace is unsure of is an empty list**, never a 503: the service down hides the
  card from that address for a minute and leaves the source standing for everybody else.
- **The group answers live in the kit** (`packages/server-kit/sign-in/group-answers.server.ts`,
  moved from Portál): per address and group, a yes or a no ten minutes, a "don't know" one, one
  question in flight per key, at most 2,000 kept. Portál's sections and Publikace's answer share it.
- **Done is _Schváleno_**, as Publikace's own overview counts it; the card is the newest active
  issue, counts and a link to its detail, never a title or a name.

## What follows

[apps/publikace/docs/architecture.md](../../apps/publikace/docs/architecture.md) § Background work
and [security.md](../../apps/publikace/docs/security.md) § The API describe the call. Another app
that asks Publikace (or any app) about a group reuses the kit's answers. In production Portál
would reach `publikace.vednemesicnik.cz` through Cloudflare from the Fly machine, which Cloudflare
refuses; #1507 decides how the two apps in one process reach each other. A reason to revisit: a
second machine, where the kept answers would need the database.

## Turned down

- **Named accounts only** — honours "without Google", but an editor-in-chief by group, the usual
  way, would never see the card.
- **The roles in Publikace's session rows** — up to seven days old, and nobody signed in to
  Publikace would have none.
- **A 503 when the service does not answer** — Portál would pause the source for every editor.
- **A cache of Publikace's own, per address** — a second copy of Portál's; the kit's per group is
  the same rule.
