# The design project

The design that decides this app lives in two artifacts on claude.ai, reached through the
`Artifact` tool.

| What              | Artifact                                          | Holds                                                                                                                                                                 |
| ----------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Design canvas** | https://claude.ai/artifact/AgzM5UUeghPpCXgRmjHNe5 | _VDM_ZADOSTI_APP_; decisions dated before the rename (#1585) keep the name Účty — the pages (`Main.dc.html` is `00 Úvod a mapa`), `navrh.css`, the design-system copy |
| **Design system** | https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD | _VDM_DESIGN_SYSTEM_ — tokens and components, shared with the magazine, Publikace, Fakturace and Schůzky                                                               |

Each artifact keeps its content under `project/`.

**The design system is the magazine's, not this app's.** The canvas carries a copy of it under
`project/ds/vednemsnkdesignsystem-4b4840/` and loads the components from its `_ds_bundle.js`.
Whatever Žádosti needs and the system lacks is added to the system rather than kept here.

## Where it starts

Schůzky's canvas (https://claude.ai/artifact/AHJtEt7yDNLuKGrLBdwyua), page `15 Účet na doméně`,
drew a first request before this app existed: `15a` the form, `15b` the confirmation, `15c` the
e-mail to the administrator, all marked _podklad pro aplikaci účtů_, and `15e` the interface
Schůzky expects from this app. Those drawings are the starting point, not the answer: the
request here is the account's, not a meeting's, and the address is proven by a code rather than
by an invitation.

## Pages

First drawn on 30 Nov 2026. Every screen has an anchor (`10a`) that is never renumbered.

| Page                                | File                                     | Anchors                   | What it draws                                                                                                                                                                                                                                                           |
| ----------------------------------- | ---------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 00 Úvod a mapa                      | `Main.dc.html`                           | 00a–00d                   | what the app does, who and how, the map, the legend                                                                                                                                                                                                                     |
| 03 K rozhodnutí                     | `03-K-rozhodnuti.dc.html`                | 03a–03b                   | open questions, what is decided                                                                                                                                                                                                                                         |
| 10 Žádost                           | `10-Zadost.dc.html`                      | 10a–10h                   | the form, the code, the request sent, a request already waiting, phone, a long address, the wait and a send without an answer, the fields' errors                                                                                                                       |
| 11 E-maily                          | `11-E-maily.dc.html`                     | 11a–11p                   | the code, the administrator's notice, account ready, declined, a notice without a source or a proposed address; a donation's code, notice and ending; an enrolment's code, notice, acceptance and refusal; an application's code, notice, receipt and admission         |
| 10 Žádost o potvrzení               | `10-Zadost-dar.dc.html`                  | 10i–10m                   | the donor's form, its accounts, its phone, its errors, the request sent and one already waiting                                                                                                                                                                         |
| 10 Žádost do redakce                | `10-Zadost-redakce.dc.html`              | 10n–10p                   | the enrolment's form, its errors and phone, the code step and what it ends in                                                                                                                                                                                           |
| 10 Přihláška do spolku              | `10-Zadost-spolek.dc.html`               | 10q–10y                   | the application's details, their errors, the code step and an application already waiting, the signature page, its upload and refusals, the correction, the page after sending, the draft's deletion, and the A4 declaration (`10y`)                                    |
| 20 Správa                           | `20-Sprava.dc.html`                      | 20a–20c, 20k–20m, 20q–20s | sign-in, the requests, a request, _Opravit jméno_, a request after it, a request without a source or a proposed address, a long name and address in the panel's foot, the state and its date beside or just under a name, a long administrator's address in the history |
| 20 Správa — rozhodnutí              | `20-Sprava-rozhodnuti.dc.html`           | 20d–20e, 20n–20p          | mark done, decline, a request marked done, a declined request, a decision whose e-mail did not go                                                                                                                                                                       |
| 20 Správa — přihlášení              | `20-Sprava-prihlaseni.dc.html`           | 20t–20u                   | the sign-in run out, the state after _Odhlásit se_                                                                                                                                                                                                                      |
| 20 Správa — panel                   | `20-Sprava-panel.dc.html`                | 20v                       | the version line in the panel's foot: a release, a commit, the development build, and the menu on a phone                                                                                                                                                               |
| 20 Správa — fronty                  | `20-Sprava-fronty.dc.html`               | 20x–20y                   | a queue per kind of request as items of the panel, and the strip when membership could not be checked, a request of such a kind included                                                                                                                                |
| 20 Správa — nastavení               | `20-Sprava-nastaveni.dc.html`            | 20f, 20w, 20z             | Settings with each kind's group, the administrator, the notice address and the latest change; the dialog that sets a kind's group; the app's account in its states and the banner about it                                                                              |
| 21 Potvrzení o daru                 | `21-Dary.dc.html`                        | 21a–21f                   | the donations' queue, a request, mark as sent, end without a confirmation, a request that is gone, its phone                                                                                                                                                            |
| 22 Přihlášky                        | `22-Prihlasky.dc.html`                   | 22a–22h, 22n              | the enrolments' queue, one enrolment, accept, refuse, the decided ones, and accept when the address belongs to somebody of another name                                                                                                                                 |
| 22 Přihlášky — Publikace            | `22-Prihlasky-publikace.dc.html`         | 22i–22m                   | when the roster does not answer, changed meanwhile or refused, and an acceptance not confirmed                                                                                                                                                                          |
| 23 Přihlášky do spolku              | `23-Prihlasky-spolek.dc.html`            | 23a–23d                   | the applications' queue, one application with its declaration, and one that is gone                                                                                                                                                                                     |
| 23 Přihlášky do spolku — rozhodnutí | `23-Prihlasky-spolek-rozhodnuti.dc.html` | 23e–23i                   | recording an admission, no account connected, an admission to be finished, one whose e-mail did not go, and closing without an admission                                                                                                                                |
| 24 Odkaz na formulář                | `24-Odkaz-na-formular.dc.html`           | 24a–24c                   | the button in every queue's header that copies the link to its form, with _Sdílet_ on a phone, and the address under the header when the clipboard refuses or there is no script; a queue's pages and the way back to them                                              |
| 25 Změny Nastavení                  | `25-Zmeny-Nastaveni.dc.html`             | 25a–25b                   | every change of Settings with who made it and when, its phone, the page before the first change; two people of one name in a request's history                                                                                                                          |
| 30 Napojení                         | `30-Napojeni.dc.html`                    | 30a–30b                   | the entry from Schůzky and the status API                                                                                                                                                                                                                               |
| Součástky                           | `Odkaz.dc.html`                          | —                         | the button and the address of `24a`–`24b`, which every queue imports                                                                                                                                                                                                    |
| Součástky                           | `Panel.dc.html`                          | —                         | the panel every administrator's screen imports, with the version line (`version`)                                                                                                                                                                                       |

Portál's canvas, `31a`–`31f` ([its design project](../../portal/docs/design-project.md)), draws the error page
of all four Remix apps, this one's ways on included.

The Settings page (its frame, the order of its sections, the rows and the dialogs every app shares) is
drawn once, in the design system: `components/Settings/`, `preview.html` for the drawing and
`README.md` for the rules. Page 20 draws what is Žádosti's own on it, and why where it differs.

`20g`–`20j` (adding and removing administrators, changing the notice address) are retired and never
reused: one administrator comes from the deployment, and Settings only shows it (`03b`, #1189).

URL paths in the drawings are English, the text of the app is Czech; the Czech is working copy
until the copywriter has been through it. The page chrome and the
conventions (`.sec`, `.dec`, `.anno`, `.slot`, `.tbl`) are the ones Publikace and Schůzky use.

## Written documentation

- [product.md](product.md) — people, journey, request states, rules, limits, decisions
- [architecture.md](architecture.md) — stack, identities, data model, flows, the status API, the
  UI shared with Publikace
- [security.md](security.md) — assets, trust boundaries, threats and controls, personal data

## Open decisions

`03 K rozhodnutí` lists what the design assumed and who has to confirm it (`03a`) and what is
decided (`03b`), the decisions of [product.md § Decisions](product.md#decisions) included. When one is
decided, the row moves to _Rozhodnuto ⟨datum⟩_ and the page that draws it is corrected in the
same pass.
