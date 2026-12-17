# The design project

The design that decides this app lives in two artifacts on claude.ai, reached through the
`Artifact` tool.

| What              | Artifact                                          | Holds                                                                                                                              |
| ----------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Design canvas** | https://claude.ai/artifact/24swTnYmK8YpD5cqt3TMHy | _Portál._ — the pages (`Main.dc.html` is `00 Úvod a mapa`), `navrh.css`, the design-system copy                                    |
| **Design system** | https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD | _cz.vednemesicnik design system_ — tokens and components, shared with the magazine, Publikace, Fakturace, Schůzky, Účty and Úkoly |

Each artifact keeps its content under `project/`.

**The design system is the magazine's, not this app's.** The canvas carries a copy of it under
`project/ds/vednemsnkdesignsystem-4b4840/` and loads the components from its `_ds_bundle.js`.
Whatever Portál needs and the system lacks — a dashboard card, a guide page — is added to the
system rather than kept here, shaped so another app could use it.

## Where it starts

The canvas was created on 1 Dec 2026 with the design system installed and `navrh.css` taken from
Úkoly's canvas (https://claude.ai/artifact/1wybfpGT9iwnhbWqkpTgWy), so the page chrome and the
conventions (`.sec`, `.dec`, `.anno`, `.slot`, `.tbl`) are the ones Publikace, Schůzky, Účty and
Úkoly use, and Publikace's screen cutter reads its pages: `pnpm publikace:design:screen "<saved
file>" 11a` from the root. Úkoly's `Panel.dc.html` is the model for the panel every screen here
imports.

## Pages

Every screen has an anchor (`11a`) that is never renumbered. The map of files lives on
`00 Úvod a mapa` (`Main.dc.html`) and in `project/canvas.json`; this table follows them.

First drawn on 2 Dec 2026.

| Page                    | File                          | Anchors | What it draws                                                                    |
| ----------------------- | ----------------------------- | ------- | -------------------------------------------------------------------------------- |
| 00 Úvod a mapa          | `Main.dc.html`                | 00a–00e | what the app does, who and how, the sources, the map, the legend                 |
| 03 K rozhodnutí         | `03-K-rozhodnuti.dc.html`     | 03a–03b | open questions, what is decided                                                  |
| 10 Přihlášení a skupiny | `10-Prihlaseni.dc.html`       | 10a–10c | sign-in, no group, groups unavailable                                            |
| 11 Přehled              | `11-Prehled.dc.html`          | 11a–11e | the overview with every source, a source card's states, many cards, phone, v1    |
| 12 Návody               | `12-Navody.dc.html`           | 12a–12e | the list, a guide with its history, read only, phone, not found                  |
| 13 Úprava návodu        | `13-Uprava-navodu.dc.html`    | 13a–13e | edit with preview and sharing, new, changed meanwhile, delete, errors            |
| 14 Sdílený návod        | `14-Sdileny-navod.dc.html`    | 14a–14c | without sign-in, phone, no longer shared or never was                            |
| 15 Odkazy               | `15-Odkazy.dc.html`           | 15a–15d | links by section, add and edit, order and remove, phone                          |
| 20 Nastavení            | `20-Nastaveni.dc.html`        | 20a–20b | sections and groups, administrators; edit, add and remove a section              |
| Součástky               | `Panel.dc.html`               | —       | the panel every screen after sign-in imports                                     |

The dashboard card and the reading text went into the design system as `.vdm-dashcards`,
`.vdm-dashcard` and `.vdm-prose` (`components/bundle.css`, preview `components/Dashcard/preview.html`);
their Remix components come with `packages/ui` when the app is built.

URL paths in the drawings are English, the text of the app is Czech and is working copy until the
copywriter has been through it.

## Written documentation

- [product.md](product.md) — purpose, people, the dashboard, sources, guides, rules, decisions
- [architecture.md](architecture.md) — stack, sign-in and groups, shared guides, the source
  contract, what it keeps (the data model)
- [security.md](security.md) — what it protects: the guides' Markdown, the shared path, the
  source secrets, personal data and how long it is kept

## Open decisions

`03 K rozhodnutí` lists what the design assumed and who has to confirm it, and what is decided,
the decisions of [product.md § Decisions](product.md#decisions) included. When one is decided,
the row moves to _Rozhodnuto ⟨datum⟩_ and the page that draws it is corrected in the same pass.
