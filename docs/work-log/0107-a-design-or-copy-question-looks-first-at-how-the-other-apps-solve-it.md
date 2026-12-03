# 0107. A design or copy question looks first at how the other apps solve it

- Date: 2026-12-03
- Issues: #1213, #1206, #1214

## Context

Each app has a design canvas of its own, and all of them draw from one design system (log 0069).
The designer agent read its own canvas and the system, never another app's canvas, and
"consistency" meant the neighbouring screens of one canvas. `/ask-design` briefed only that canvas,
and `/ask-copy` grepped only that app for what it already says.

The cost showed up as one mistake made several times. A long address had to wrap in the sign-in
card (#1206) after the web's administration had met the same thing, and then the panel's foot ran
out of room for a long e-mail (#1213) in every canvas that draws it. Each fix was found anew, in
one place at a time.

The code had the same gap. Shared server code moves into `packages/server-kit` when a second app
needs it (log 0103), but nothing said so for what the apps draw. Účty's _Poslat znovu_ lacks the
waiting mark (#1214), which Publikace already builds for itself.

## Outcome

- **The designer looks at how the other canvases solve the same thing** before drawing. Each
  app's guide names its design-project document, which names its canvas, its screen cutter and
  the other canvases it draws on. The designer searches their saved pages for the pattern and
  cuts only the screens that hit, without reading whole canvases. It never writes there.
- **A pattern a second app needs goes into the design system** with the edge cases its canvases
  met, rather than being drawn again. The other canvas keeps its drawing until its app asks, and
  the answer names it as what now differs.
- **Wording another canvas settled is the draft**, so the copywriter weighs one wording across the
  apps rather than two.
- **`/ask-design` puts the other apps' drawings and code in the brief**, under _Co už design
  říká_, so the designer has the evidence rather than having to find it.
- **`/ask-copy` greps every app and `packages/ui`** for what is already said for the same thing,
  and quotes it in the thread, since the copywriter cannot read files.
- **What a second Remix app needs moves into a package** in the change that needs it, as log 0103
  settled for the server code. One app's code stays in the app until then.

## What follows

- #1214 is the first case of the code rule: the waiting mark moves out of Publikace into
  `packages/ui` rather than being written again in Účty.
- Searching other canvases costs tokens on every design question. If the answers show it rarely
  finds anything, narrow it to components and states.
- The web cannot import `packages/ui` (React Router, not Remix). For the web, the rule stops at
  the design system and the wording.

## Turned down

- **Reading every canvas in full** on each question: a canvas runs to tens of thousands of
  tokens, and a search for the pattern finds the same screens.
- **Letting the designer fix another app's canvas** in the same pass: a canvas is changed by its
  own app's questions, and an unasked redraw is answered against nobody's brief.
- **Moving code into a package on first use**: one app cannot show what is generic, and a
  package shaped by one use takes a second change to fit the next.
