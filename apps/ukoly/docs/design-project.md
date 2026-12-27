# The design project

The design that decides this app lives in two artifacts on claude.ai, reached through the
`Artifact` tool.

| What              | Artifact                                          | Holds                                                                                                                    |
| ----------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Design canvas** | https://claude.ai/artifact/1wybfpGT9iwnhbWqkpTgWy | _VDM_UKOLY_APP_ — the pages (`Main.dc.html` is `00 Úvod a mapa`), `navrh.css`, the design-system copy                    |
| **Design system** | https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD | _VDM_DESIGN_SYSTEM_ — tokens and components, shared with the magazine, Publikace, Fakturace, Schůzky, Žádosti and Portál |

Each artifact keeps its content under `project/`.

**The design system is the magazine's, not this app's.** The canvas carries a copy of it under
`project/ds/vednemsnkdesignsystem-4b4840/` and loads the components from its `_ds_bundle.js`.
Whatever Úkoly needs and the system lacks — a board column, a task card — is added to the system
rather than kept here, shaped so another app could use it.

## Where it starts

The canvas was created on 1 Dec 2026 with the design system installed and `navrh.css` taken from
Žádosti's canvas (https://claude.ai/artifact/AgzM5UUeghPpCXgRmjHNe5), so the page chrome and the
conventions (`.sec`, `.dec`, `.anno`, `.slot`, `.tbl`) are the ones every app's canvas
uses, and the repository's screen cutter reads its pages: `pnpm -s design:screen "<saved file>"
11a` from the root. Žádosti's `Panel.dc.html` is the model for the panel every screen here imports.

## Pages

Every screen has an anchor (`11a`) that is never renumbered. The map of files lives on
`00 Úvod a mapa` (`Main.dc.html`) and in `project/canvas.json`; this table follows them.

First drawn on 1 Dec 2026, completed for the first version on 26 Dec 2026.

| Page                    | File                         | Anchors | What it draws                                                                                                                                             |
| ----------------------- | ---------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 00 Úvod a mapa          | `Main.dc.html`               | 00a–00e | what the app does, who and how, the states, the map, the legend                                                                                           |
| 03 K rozhodnutí         | `03-K-rozhodnuti.dc.html`    | 03a–03b | open questions, what is decided                                                                                                                           |
| 10 Přihlášení a přehled | `10-Prihlaseni.dc.html`      | 10a–10e | sign-in, no board, groups unavailable, the overview, phone                                                                                                |
| 11 Nástěnka             | `11-Nastenka.dc.html`        | 11a–11h | the board, a card, the filter by solver, empty, closed and an administrator outside the group, phone, the filter on a phone, a board whose tasks are over |
| 12 Přesun a řazení      | `12-Presun.dc.html`          | 12a–12c | the order mode of one column, dragging on the board, phone                                                                                                |
| 13 Úkol                 | `13-Ukol.dc.html`            | 13a–13g | a task by state and viewer, history, an administrator outside the group, phone, changed meanwhile                                                         |
| 14 Dialogy úkolu        | `14-Dialogy.dc.html`         | 14a–14e | finish with a result, cancel, take a solver off, delete, back to the backlog                                                                              |
| 15 Nový a úprava        | `15-Formular.dc.html`        | 15a–15d | add, errors, edit changed meanwhile, phone                                                                                                                |
| 16 Moje úkoly           | `16-Moje-ukoly.dc.html`      | 16a–16c | the person's tasks across boards, empty, phone                                                                                                            |
| 17 Archiv               | `17-Archiv.dc.html`          | 17a–17b | cancelled and older done tasks, deleted rows, a search that finds nothing                                                                                 |
| 20 Nastavení            | `20-Nastaveni.dc.html`       | 20a–20d | boards and administrators, add a board, edit and close one, remove an administrator, phone and an unknown group                                           |
| 31 Chybové stránky      | `31-Chybove-stranky.dc.html` | 31a     | the shared error page with Úkoly's one way on                                                                                                             |
| Součástky               | `Panel.dc.html`              | —       | the panel every screen imports                                                                                                                            |

The board, the task card and the row of avatars are in the design system as `.vdm-board`,
`.vdm-taskcard` and `.vdm-avatars` (`components/bundle.css`, preview `components/Board/preview.html`),
the tabs as `.vdm-tabs` and the filter's choice of people as `.vdm-statefilter__pick`. The first three
and the filter are components of `packages/ui`. A card's button comes there with #1884,
what the order mode and dragging need with #1849, and the tabs with the archive (#1851). What the package holds already, the history with its second row and
fold (`13d`) among it, is in
[its components](../../../packages/ui/docs/components.md).

The Settings page (its frame, the order of its sections, the rows and the dialogs every app shares) is
drawn once, in the design system: `components/Settings/`, `preview.html` for the drawing and
`README.md` for the rules. Page 20 draws what is Úkoly's own on it, and why where it differs.

URL paths in the drawings are English (`/boards/spolek`), the text of the app is Czech and has been
through the copywriter; what shaped it is in [copy-context.md](copy-context.md).

## Writing

The session that asks writes only under `questions/`, and `uploads/` for reference material the
user asked to hand over. The rest is the designer's. The steps of a publish, with the `Artifact` tool
or with `mcp__claude-artifacts__*`, are those of
[Publikace's document](../../publikace/docs/design-project.md#writing) with this canvas as the
`url`: read the bare address for the version, read fresh what you change, publish once.
`project/canvas.json` goes in only when the layout changes. Úkoly's questions go to this canvas, also
when the answer changes the design system.

## The questions index

`questions/` is `/ask-design`'s working folder, and `questions/_index.json` holds what retiring a pair
needs to know, in the shape [Publikace's document](../../publikace/docs/design-project.md#the-questions-index)
describes: `topic`, `asked`, `for`, `answered`, `names` and `wroteTo`. An entry of `wroteTo` here names
its screen by `anchor`, where Publikace's says `screen`:

```json
{ "doc": "12-Presun.dc.html", "anchor": "12a", "witness": "Ukončit řazení" }
```

## Written documentation

- [product.md](product.md) — people, boards, a task, states, rules, retention, decisions
- [architecture.md](architecture.md) — stack, sign-in and groups, data model, routes, the source
  API for Portál
- [security.md](security.md) — assets, trust boundaries, threats and controls, personal data
- [copy-context.md](copy-context.md) — what the copywriter knows of the app: terms, states, voice

## Open decisions

`03 K rozhodnutí` lists what the design assumed and who has to confirm it, and what is decided,
the decisions of [product.md § Decisions](product.md#decisions) included. When one is decided,
the row moves to _Rozhodnuto ⟨datum⟩_ and the page that draws it is corrected in the same pass.
