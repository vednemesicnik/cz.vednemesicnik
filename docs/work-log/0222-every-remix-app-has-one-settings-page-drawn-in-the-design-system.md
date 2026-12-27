# 0222. Every Remix app has one Settings page, drawn in the design system

- Date: 2026-12-27
- Issues: #1869, part of #1868

## Context

Settings was drawn five times, once on each app's canvas, and the drawings answered the same
questions differently: hairlines or boxes, the last sign-in or who added an administrator, a
question at 360 or 480 px, with the name in its title or without. The code followed them, so the
same thing looked and was built differently in each app.

## Outcome

- **The page and its parts are drawn once, in the design system** (its card _Settings_), at 1280
  and 390 px. An app's canvas draws only what is the app's own and says why where it differs.
- **The frame** is a 640 px column with its sections under a hairline, in Žádosti too, and no
  sentence under the page's title.
- **What concerns the whole page** (an account that is not connected, no section that tells Portál its
  members) stands above the title, not under it.
- **The order** is who gets in, what only this app has, _Účty ‹aplikace›_, _Úlohy na pozadí_.
- **An administrator's second line** is the day the right was given, and who gave it where the app
  stores that. The last sign-in is shown nowhere. In Publikace a named account need not be an
  administrator, so its line is the day the account was added. Two have no day: the first
  administrator, _První správce_ in Portál and Úkoly, and the one Žádosti's deployment names, who has no
  such line.
- **A label and its value** are one row, `.vdm-detail-row`, whether the value can be changed or not.
- **A question is 360 px, a form 480 px.** A question's title names the kind of thing and its body
  the thing itself; its red button repeats the title. Both are left by _Zpět_.
- **A list whose rows have two actions** puts them under the text below 480 px of its own width.

## What follows

- The code catches up in #1870 to #1875. Until then Settings looks as it did: its blocks in the
  design system are new, and no component draws them yet.
- An app that gets Settings later starts from the shared drawing and brings only its content.
- If Schůzky or Publikace ever stores who gave the right, its line takes the same ending as Portál's
  and Úkoly's. That is a new column, so an issue of its own.

## Turned down

- **The last sign-in as the second line**: not every app stores it, and an association with a
  handful of administrators does not decide a removal by it.
- **Framed boxes at 860 px**, as Žádosti had: four apps already stood on hairlines, and a row's text
  and its action are closer together at 640 px. A box stays for an account's card, a thing with a
  state.
- **A new row for a value that can be changed**: Publikace already had two shapes of a label and its
  value on one page, and this would have been a third.
- **The name in a question's title**: a long name of a Google group would run the title to
  four lines.
- **_Zrušit_ as the way out of a dialog in Publikace**, which the design system kept until now: the
  word names an act there (_Zrušit předání_), as it does in the other apps.
