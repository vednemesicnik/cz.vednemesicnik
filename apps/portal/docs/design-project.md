# The design project

The design that decides this app lives in two artifacts on claude.ai, reached through the
`Artifact` tool.

| What              | Artifact                                          | Holds                                                                                                                   |
| ----------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Design canvas** | https://claude.ai/artifact/24swTnYmK8YpD5cqt3TMHy | _VDM_PORTAL_APP_ — the pages (`Main.dc.html` is `00 Úvod a mapa`), `navrh.css`, the design-system copy                  |
| **Design system** | https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD | _VDM_DESIGN_SYSTEM_ — tokens and components, shared with the magazine, Publikace, Fakturace, Schůzky, Žádosti and Úkoly |

Each artifact keeps its content under `project/`.

**The design system is the magazine's, not this app's.** The canvas carries a copy of it under
`project/ds/vednemsnkdesignsystem-4b4840/` and loads the components from its `_ds_bundle.js`.
Whatever Portál needs and the system lacks — a dashboard card — is added to the
system rather than kept here, shaped so another app could use it.

## Where it starts

The canvas was created on 1 Dec 2026 with the design system installed and `navrh.css` taken from
Úkoly's canvas (https://claude.ai/artifact/1wybfpGT9iwnhbWqkpTgWy), so the page chrome and the
conventions (`.sec`, `.dec`, `.anno`, `.slot`, `.tbl`) are the ones every
app's canvas uses, and the repository's screen cutter reads its pages: `pnpm -s design:screen
"<saved file>" 11a` from the root. Úkoly's `Panel.dc.html` is the model for the panel every screen here
imports.

## Pages

Every screen has an anchor (`11a`) that is never renumbered. The map of files lives on
`00 Úvod a mapa` (`Main.dc.html`) and in `project/canvas.json`; this table follows them.

First drawn on 2 Dec 2026.

| Page                    | File                         | Anchors | What it draws                                                                                                         |
| ----------------------- | ---------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------- |
| 00 Úvod a mapa          | `Main.dc.html`               | 00a–00e | what the app does, who and how, the sources, the map, the legend                                                      |
| 03 K rozhodnutí         | `03-K-rozhodnuti.dc.html`    | 03a–03b | open questions, what is decided                                                                                       |
| 10 Přihlášení a skupiny | `10-Prihlaseni.dc.html`      | 10a–10c | sign-in, no group, groups unavailable                                                                                 |
| 11 Přehled              | `11-Prehled.dc.html`         | 11a–11e | the overview with every source, a source card's states, many cards, phone, v1                                         |
| 12 Návody               | `12-Navody.dc.html`          | 12a–12e | Dokumenty's starting point (#1546): the list, a guide with its history                                                |
| 13 Úprava návodu        | `13-Uprava-navodu.dc.html`   | 13a–13e | Dokumenty's starting point (#1546): edit with preview and sharing, delete                                             |
| 14 Sdílený návod        | `14-Sdileny-navod.dc.html`   | 14a–14c | Dokumenty's starting point (#1546): a guide without sign-in                                                           |
| 15 Odkazy               | `15-Odkazy.dc.html`          | 15a–15d | links by section, add and edit, order and remove, phone                                                               |
| 20 Nastavení            | `20-Nastaveni.dc.html`       | 20a–20e | sections and groups, administrators; edit, add and remove a section, remove an administrator, the changes of Settings |
| 30 Manuál               | `30-Manual.dc.html`          | 30a     | the manual in the panel's foot; `30b` says no other page links it (#1554)                                             |
| 31 Chybová stránka      | `31-Chybova-stranka.dc.html` | 31a–31f | the error page of all four Remix apps: 404, 403, 500, a sent form, phone                                              |
| Součástky               | `Panel.dc.html`              | —       | the panel every screen after sign-in imports                                                                          |

The dashboard card and the reading text went into the design system as `.vdm-dashcards`,
`.vdm-dashcard` and `.vdm-prose` (`components/bundle.css`, preview `components/Dashcard/preview.html`);
`.vdm-prose` is `Prose`, with `ProseTable` for its table frame, in `packages/ui` (#1502), which
Portál no longer uses; the card is `Dashcards` and `Dashcard` with its parts in `packages/ui` (#1504).

The Settings page (its frame, the order of its sections, the rows and the dialogs every app shares) is
drawn once, in the design system: `components/Settings/`, `preview.html` for the drawing and
`README.md` for the rules. Page 20 draws what is Portál's own on it, and why where it differs.

**Pages 12–14, the guides in `11a` and _Návody_ in `Panel.dc.html` are no longer Portál's.** The guides left Portál on 18 Dec
2026 for an app of their own, Dokumenty (#1546, deferred, #1547), and those drawings are its
starting point; Portál's overview shows a section's links only. The canvas is left as it is until
Dokumenty takes them.

URL paths in the drawings are English, the text of the app is Czech and is working copy until the
copywriter has been through it.

## Written documentation

- [product.md](product.md) — purpose, people, the dashboard, sources, rules, decisions
- [architecture.md](architecture.md) — stack, sign-in and groups, the source contract, what it keeps (the data model)
- [security.md](security.md) — what it protects: sign-in, who sees and changes what, the links,
  the source secrets, personal data and how long it is kept

## Open decisions

`03 K rozhodnutí` lists what the design assumed and who has to confirm it, and what is decided,
the decisions of [product.md § Decisions](product.md#decisions) included. When one is decided,
the row moves to _Rozhodnuto ⟨datum⟩_ and the page that draws it is corrected in the same pass.
