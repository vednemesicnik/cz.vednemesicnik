# The design project

The design that decides this app lives in two artifacts on claude.ai, reached through the
`Artifact` tool.

| What              | Artifact                                          | Holds                                                                                                                     |
| ----------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Design canvas** | https://claude.ai/artifact/1wybfpGT9iwnhbWqkpTgWy | _Úkoly._ — the pages (`Main.dc.html` is `00 Úvod a mapa`), `navrh.css`, the design-system copy                            |
| **Design system** | https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD | _cz.vednemesicnik design system_ — tokens and components, shared with the magazine, Publikace, Fakturace, Schůzky and Účty |

Each artifact keeps its content under `project/`.

**The design system is the magazine's, not this app's.** The canvas carries a copy of it under
`project/ds/vednemsnkdesignsystem-4b4840/` and loads the components from its `_ds_bundle.js`.
Whatever Úkoly needs and the system lacks — a board column, a task card — is added to the system
rather than kept here, shaped so another app could use it.

## Where it starts

The canvas was created on 1 Dec 2026 with the design system installed and `navrh.css` taken from
Účty's canvas (https://claude.ai/artifact/AgzM5UUeghPpCXgRmjHNe5), so the page chrome and the
conventions (`.sec`, `.dec`, `.anno`, `.slot`, `.tbl`) are the ones Publikace, Schůzky and Účty
use, and Publikace's screen cutter reads its pages: `pnpm publikace:design:screen "<saved file>"
11a` from the root. Účty's `Panel.dc.html` is the model for the panel every screen here imports.

## Pages

Every screen has an anchor (`11a`) that is never renumbered. The map of files lives on
`00 Úvod a mapa` (`Main.dc.html`) and in `project/canvas.json`; this table follows them.

First drawn on 1 Dec 2026 (question `u9q9bb7z`).

| Page                    | File                      | Anchors | What it draws                                                                   |
| ----------------------- | ------------------------- | ------- | ------------------------------------------------------------------------------- |
| 00 Úvod a mapa          | `Main.dc.html`            | 00a–00e | what the app does, who and how, the states, the map, the legend                 |
| 03 K rozhodnutí         | `03-K-rozhodnuti.dc.html` | 03a–03b | open questions, what is decided                                                 |
| 10 Přihlášení a přehled | `10-Prihlaseni.dc.html`   | 10a–10e | sign-in, no board, groups unavailable, the overview, phone                      |
| 11 Nástěnka             | `11-Nastenka.dc.html`     | 11a–11f | the board, a card, filters, empty, closed, phone                                |
| 12 Přesun a řazení      | `12-Presun.dc.html`       | 12a–12c | ordering without script, dragging, phone                                        |
| 13 Úkol                 | `13-Ukol.dc.html`         | 13a–13g | a task by state and viewer, history, changed meanwhile                          |
| 14 Dialogy úkolu        | `14-Dialogy.dc.html`      | 14a–14e | finish with a result, cancel, take a solver off, delete, back to the backlog     |
| 15 Nový a úprava        | `15-Formular.dc.html`     | 15a–15d | add, edit, changed meanwhile, phone                                             |
| 16 Moje úkoly           | `16-Moje-ukoly.dc.html`   | 16a–16c | the person's tasks across boards, empty, phone                                  |
| 17 Archiv               | `17-Archiv.dc.html`       | 17a–17b | cancelled and older done tasks, deleted rows, search                            |
| 20 Nastavení            | `20-Nastaveni.dc.html`    | 20a–20c | boards and administrators, add a board, close one                               |
| Součástky               | `Panel.dc.html`           | —       | the panel every screen imports                                                  |

The board, the task card and the row of avatars went into the design system as `.vdm-board`,
`.vdm-taskcard` and `.vdm-avatars` (`components/bundle.css`, preview `components/Board/preview.html`);
their Remix components come with `packages/ui` when the app is built.

URL paths in the drawings are English (`/boards/spolek`), the text of the app is Czech and is
working copy until the copywriter has been through it.

## Written documentation

- [product.md](product.md) — people, boards, a task, states, rules, retention, decisions
- [architecture.md](architecture.md) — stack, sign-in and groups, data model, routes, the source
  API for Portál
- [security.md](security.md) — assets, trust boundaries, threats and controls, personal data

## Open decisions

`03 K rozhodnutí` lists what the design assumed and who has to confirm it, and what is decided,
the decisions of [product.md § Decisions](product.md#decisions) included. When one is decided,
the row moves to _Rozhodnuto ⟨datum⟩_ and the page that draws it is corrected in the same pass.
