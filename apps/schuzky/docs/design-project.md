# The design project

The design that decides this app lives in two artifacts on claude.ai, reached through the
`Artifact` tool.

| What              | Artifact                                          | Holds                                                                                                   |
| ----------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| **Design canvas** | https://claude.ai/artifact/AHJtEt7yDNLuKGrLBdwyua | _VDM_SCHUZKY_APP_ — the pages (`Main.dc.html` is `00 Úvod a mapa`), `navrh.css`, the design-system copy |
| **Design system** | https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD | _VDM_DESIGN_SYSTEM_ — tokens and components, shared with the magazine, Publikace, Fakturace and Žádosti |

Each artifact keeps its content under `project/`.

**The design system is the magazine's, not this app's.** The canvas carries a copy of it under
`project/ds/vednemsnkdesignsystem-4b4840/` and loads the components from its `_ds_bundle.js`.
Whatever Schůzky needs and the system lacks is added to the system rather than kept here. The
first were the vote choice (the tile radio with the tones `.vdm-radio--yes`, `--maybe`, `--no`)
and the vote cell (`.vdm-votecell`), taken into the system on 5 Dec 2026.

## Pages

| Page                        | File                                     | Anchors              |
| --------------------------- | ---------------------------------------- | -------------------- |
| 00 Úvod a mapa              | `Main.dc.html`                           | 00a–00e              |
| 03 K rozhodnutí             | `03-K-rozhodnuti.dc.html`                | 03a–03b              |
| 10 Přihlášení               | `10-Prihlaseni.dc.html`                  | 10a–10d              |
| 11 Schůzky                  | `11-Schuzky.dc.html`                     | 11a–11f              |
| 12 Nová schůzka             | `12-Nova-schuzka.dc.html`                | 12a–12f              |
| 13 Hlasování                | `13-Hlasovani.dc.html`                   | 13a–13h, 13k         |
| 13 Hlasování s kalendářem   | `13-Hlasovani-kalendar.dc.html`          | 13i, 13j             |
| 14 Výsledky a termín        | `14-Vysledky.dc.html`                    | 14a–14e, 14k         |
| 14 Termíny k výběru         | `14-Vysledky-terminy.dc.html`            | 14ag                 |
| 14 Pozvat další             | `14-Vysledky-pozvat.dc.html`             | 14l, 14m             |
| 14 Úprava schůzky           | `14-Vysledky-uprava.dc.html`             | 14f–14h, 14n–14p     |
| 14 Prodloužení a připomínka | `14-Vysledky-prodlouzeni.dc.html`        | 14i, 14j, 14ac, 14ad |
| 14 Zrušení schůzky          | `14-Vysledky-zruseni.dc.html`            | 14q–14v              |
| 14 Změna termínu            | `14-Vysledky-zmena-terminu.dc.html`      | 14w–14y              |
| 14 Úprava potvrzené schůzky | `14-Vysledky-uprava-potvrzene.dc.html`   | 14z, 14aa, 14ab      |
| 14 Potvrzení a kalendář     | `14-Vysledky-potvrzeni-kalendar.dc.html` | 14ae, 14af           |
| 14 E-maily hostům           | `14-Vysledky-emaily-hostum.dc.html`      | 14ah–14al            |
| 15 Účet na doméně           | `15-Ucet-na-domene.dc.html`              | 15a–15e              |
| 16 Nastavení                | `16-Nastaveni.dc.html`                   | 16a–16e              |
| 16 Skupiny v Nastavení      | `16-Nastaveni-skupiny.dc.html`           | 16f, 16g             |
| 16 Kalendář spolku          | `16-Nastaveni-kalendar.dc.html`          | 16h–16j              |
| 16 Změny Nastavení          | `16-Nastaveni-zmeny.dc.html`             | 16k                  |
| 17 Otevřený odkaz           | `17-Otevreny-odkaz.dc.html`              | 17a–17h              |
| 30 Tmavý režim              | `30-Tmavy-rezim.dc.html`                 | 30a                  |
| 31 Široké okno              | `31-Siroke-okno.dc.html`                 | 31a–31b              |
| 32 Úzké okno                | `32-Uzke-okno.dc.html`                   | 32a–32c              |
| 40 Náměty z webu            | `40-Namety.dc.html`                      | 40a–40f              |
| Součástky                   | `Panel.dc.html`                          | —                    |

Portál's canvas, `31a`–`31f` ([its design project](../../portal/docs/design-project.md)), draws the error page
of all four Remix apps, this one's ways on included.

The Settings page (its frame, the order of its sections, the rows and the dialogs every app shares) is
drawn once, in the design system: `components/Settings/`, `preview.html` for the drawing and
`README.md` for the rules. Page 16 draws what is Schůzky's own on it, and why where it differs.

Every screen has an anchor (`13a`) that never gets renumbered. URL paths in the drawings are
English (`/m/{key}`), the text of the app is Czech. The page chrome and the conventions
(`.sec`, `.dec`, `.anno`, `.slot`, `.tbl`) are the ones Publikace uses.

## Written documentation

The canvas draws the screens; the rules behind them are written down here:

- [product.md](product.md) — people, journey, meeting states, notifications, retention
- [architecture.md](architecture.md) — stack, identities, data model, flows, background jobs
- [security.md](security.md) — assets, trust boundaries, threats and controls, personal data
- [google-workspace.md](google-workspace.md) — what Google allows and the Admin console checklist
- [review-2026-11-23.md](review-2026-11-23.md) — findings of the first review and where the design changed
- [copy-context.md](copy-context.md) — what the copywriter gets in every `/ask-copy` thread; until
  a string has been through it, the Czech on the canvas is working copy

## Open decisions

`03 K rozhodnutí` lists what the design assumed and who has to confirm it. When one is decided,
the row moves to _Rozhodnuto ⟨datum⟩_ and the page that draws it is corrected in the same pass.
