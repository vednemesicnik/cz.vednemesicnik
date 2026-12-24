# 0200. A final version is not marked while its Doc has an open suggestion

- Date: 2026-12-24
- Issues: #1764, epic #1595

## Context

The round trip against the test Drive found that the authors approve other words than the ones printed. The PDF
they get is Drive's export of the Doc, which prints an open suggestion in the text. The copy in the print folder
is made without comments and suggestions (log 0196), and so leaves it out. Nothing said what happens to a
suggestion nobody has resolved by the time the version is marked.

## Outcome

- **Marking a version, the first or a later one, stores nothing while a suggestion is open.** The dialog says to
  accept or reject it in the Doc, and is confirmed again after that. There is no way around it.
- **Any suggestion counts**, one of formatting too: the PDF shows them all.
- **They are read before the export and again after it.** One resolved while Google makes the PDF may be printed
  in it and is found by the first reading, one added meanwhile by the second. A single reading would miss one or
  the other, and a rejection may leave no revision for the app to notice later.
- **Suggestions that were not read stop the step** as a Drive that does not answer does.

## What follows

- The reading is the comment digest's, so #1750 can make both lighter at once. For this step it matters that the
  list has every kind of suggestion the PDF prints, not that its IDs stay the same.
- A suggestion Google reports and nobody finds in the Doc would keep an article from ever being marked. What the
  real Drive does is checked by hand
  ([real-drive-round-trip.md](../../apps/publikace/docs/real-drive-round-trip.md) § The final version), and a
  case like that is the reason to revisit this.
- A version marked before this keeps its PDF as it is.

## Turned down

- **A PDF of a copy without the suggestions**, with a note in the dialog that some were left out. It never blocks,
  but it turns down for the editor what may be the correction the proofreader forgot to accept. Accepting it later
  makes the article _Upraveno po schválení_ and asks every author again. It would also leave one more temporary
  file on Drive to clean up.
- **Asking when the dialog opens**: the page would wait for Google each time, and the answer could be old by the
  time it is confirmed.
