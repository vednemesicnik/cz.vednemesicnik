# 0172. Publikace answers Portál a card per role, and a source's kind may name its own first line

- Date: 2026-12-19
- Issues: #1573

## Context

Publikace answered Portál one card, the newest active issue's progress, to editors-in-chief alone
(log 0169). What waits for a hand in Publikace, the replies in _Ke kontrole_ and the texts to take
in `/proofreading`, was seen only inside Publikace. A proofreader is a second role with its own
rule (the address in Nastavení › Korektura, or a member of that group, `app/auth/access.server.ts`),
and Portál's card took its first line from the source, _Publikace · rozpracované vydání_, which
is true of the progress card only.

## Outcome

- **A card per role, each decided on its own.** An editor-in-chief gets `issue-progress` and
  `review` (articles and artworks in _Ke kontrole_, the oldest arrival, `/review`); a proofreader
  gets `proofreading` (`queueCount()`, the oldest handover, `/proofreading`). Both waiting cards
  are sent with 0. The proofreader half of `decideAccess` is
  `app/auth/proofreader-standing.server.ts`; both halves share one kit group-answers store, and a
  role the membership service cannot vouch for leaves out only its own cards.
- **It narrows log 0169.** An answer Publikace is unsure of leaves out that role's cards rather
  than the whole answer, and a named editor-in-chief is still asked of the service whether they
  are a proofreader, so a named account no longer stays in the process. An unknown group is kept
  as a no, ten minutes, as the sign-in keeps it.
- **The count is the panel's.** Each store's summary (count and oldest time) is the one query the
  panel's `reviewCount()` and `queueCount()` derive from, so Portál and Publikace cannot disagree.
- **A catalogue kind may carry its own `label`.** Publikace's source line is plain _Publikace_;
  `issue-progress` keeps _Publikace · rozpracované vydání_ as its own.

## What follows

[apps/publikace/docs/architecture.md](../../apps/publikace/docs/architecture.md) § Background work,
[security.md](../../apps/publikace/docs/security.md) § The API and
[apps/portal/docs/architecture.md](../../apps/portal/docs/architecture.md) § Sources describe it.
Another role in Publikace that waits on something adds its card the same way, its standing asked
of the shared answers.

## Turned down

- **One label for the whole source** — the progress card's words would sit on the waiting cards.
- **A second source for the proofreaders** — two calls, two secrets and two pauses for one app.
- **_Chyba_ and _Upraveno po schválení_ in the review card** — rare, shown on the issue detail
  the progress card leads to (#1573 § Not in scope).
