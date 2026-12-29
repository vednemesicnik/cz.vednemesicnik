# 0235. One appearance switch for all the Remix apps, and no signpost in Settings

- Date: 2026-12-29
- Issues: #1946, part of #1602; the switch is #1976

## Context

Fakturace came with two things no other Remix app has: a switch between light, dark and the system,
and Settings as a signpost to six pages. Taking it over with the shared look asked whether to drop
them, or to give them to every app.

Publikace's canvas had turned a switch down (`30c`): people choose the mode in their browser. A
browser's setting applies to every site, so it does not answer somebody who wants one of our apps
otherwise. Log 0222 drew one Settings page for every app and did not weigh a signpost.

## Outcome

- **The Remix apps get one switch together, with one choice** (#1976), kept in a cookie on
  `.vednemesicnik.cz` that holds a colour and nothing else. Fakturace's own switch goes; until the
  shared one comes, it follows the system as the others do.
- **It stands in the panel's foot**, the one place everybody signed in sees. In most apps
  Settings opens to administrators alone, in Publikace to editors.
- **It holds in the browser, not for the account.** The apps share no store of people. The web's
  administration keeps its own choice, stored with the account.
- **Settings is one page in every app.** A long topic is a section with a sentence on its state and
  a link to its own page, as _Úlohy na pozadí_ already is. In Fakturace that is the texts of the
  e-mails, the lists and one's own account (its canvas, `9a`, `9i` to `9l`).
- **Fakturace signs out at once** (`3g`), as the others do, where it used to ask.

## What follows

- Fakturace's part is drawn, and the code follows in #1954. Until then the app keeps its switch, its
  signpost and the question at signing out.
- `Document` in `packages/ui` has to read the cookie on every page it draws, sign-in and error pages
  included, or a page would flip between the modes. The manuals are cached publicly and keep
  following the system.
- Portál's rule against a session cookie on the shared domain stands: it protects sign-ins, and a
  colour lets nobody in.
- An app whose Settings grows moves the long topic to a page of its own, never the whole page to a
  signpost.

## Turned down

- **The switch in Fakturace alone**: the odd one out, and a person would still have no choice in the
  other five.
- **A cookie for each app, or a column in each database**: the same choice made six times.
- **A signpost in every app's Settings**: Portál and Úkoly have two sections each, so it would add a
  press and show nothing more.
- **A signpost in Fakturace alone**: the state of every topic at a glance was its reason, and the
  sentence in each section keeps that.
