# Portál

The intranet of Vedneměsíčník, z. s., and its newsroom, on `portal.vednemesicnik.cz`. A person
signs in with their account on the domain, and the groups they are in decide what their
dashboard shows: what waits for them in the association's other apps, and the links and records of
their groups. The association's texts, the guides among them, wait for an app of their own,
[Dokumenty](../dokumenty/README.md).

The interface is Czech, because the people using it are. The code is English.

**Status: released as `portal-v1.0.0`.** The folder is the workspace package `portal`: a
Remix 3 app on `packages/ui` and `packages/server-kit`, built in the epic
[#1497](https://github.com/vednemesicnik/cz.vednemesicnik/issues/1497). Everybody on
the domain signs in and sees the sections of their groups with their links on the overview, above
them the cards of the other apps, Publikace's (#1505, #1573), Žádosti's (#1567), Schůzky's
(#1568) and Úkoly's (#1853), the
members of the association keep those links on `/links`, and an administrator maps sections to
groups in Settings; the manual is at `/manual`. The host serves it on `portal.vednemesicnik.cz`.
Its issues carry the label `portal` and sit on the board
[Portál (9)](https://github.com/orgs/vednemesicnik/projects/9); how to work on it is in
[AGENTS.md](AGENTS.md).

The written design: [product](docs/product.md), [architecture](docs/architecture.md) with the
data model in its § What it keeps, and [security](docs/security.md); the screens are drawn in the
canvas the [design project](docs/design-project.md) names.

Fictional data only, as in every vednemesicnik repository: `vednemesicnik.test` for the
association, `external.test` for everybody else.
