# 0178. Every Remix app says a waiting and a failed page change, through the parts every page already draws

- Date: 2026-12-21
- Issues: #1600

## Context

Publikace has shown a page change that waits on the server since #1133 and one that failed since
#1148: a line along the window's top after 300 ms, a toast, and a Callout in a dialog, whose page
underneath is `inert`. The code was its own (log 0101). Portál, Schůzky and Žádosti wait on the
membership service too, once a kept answer is 10 minutes old, Žádosti since its queues are decided by
group (#1586), and showed nothing: a click seemed ignored, and a connection that fell left the old
page as if nothing had happened.

## Outcome

- **The parts live in `packages/ui`, inside what a page draws anyway**, so a new page or dialog has
  them without asking: `AppShell` draws the phone menu's region for a screen reader, `DialogBody`
  starts with the Callout, `PageToasts` draws the toast. An app adds one line, `PageChangeWait` in
  its `Document`.
- **A send within the page that fails keeps the page, whatever the answer.** Log 0177 showed the
  error page after one in these three apps. A page with a toast or a dialog's Callout now says
  _Zkontrolujte, jestli se změna projevila._ over what the person filled in, and asks nobody to send
  again. A failed `GET` still shows the error page when the server answered with one.
- **The step after a failed send leads to the page the person was on**, which is the address of the
  request that drew it. Settings drawn after a refused form stands at an address that takes only
  that form, so it names its own (`pageHref`), as does the page Žádosti answers an action with when a
  group could not be asked, and Schůzky's card after a vote through the open link,
  drawn once, names none.
- **The dialog's Callout hides only an older error**, not a warning that still holds, such as
  Schůzky's that no Meet link can be added later. In Publikace two warnings stay for the same reason.
- **A page that says its own sends keeps saying them.** Žádosti's applicant's pages have
  `NoAnswerMessage`; on the code step the toast says only that a page did not open
  (`isSendSaidByPage`).

## What follows

- The forms that load a whole page (`data-rmx-document`) stay so: the browser shows their wait, and
  its step back finds the text (log 0177). Most of them need the whole page for `autofocus` too.
- A dialog's form sent within the page carries `returnMark()`, or its Callout offers no page.
- A toast on a `CardPage` is fixed to the window's corner. In the card's flex row it pushed the card
  aside, which nobody had seen on Schůzky's card.

## Turned down

- **`PageChangeWait` in the shared `Document`.** The error page stands in the same one, holds no
  island and loads a whole page from each of its links.
- **A dialog body of its own for the Callout**, as Publikace had. Every dialog of the four apps
  stands at its own address, so the plain one would only be the one that forgot it.
- **Two pull requests, the move first.** The package would have held parts only one app uses.
