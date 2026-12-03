# 0107. A design or copy question looks first at how the other apps solve it

- Date: 2026-12-03
- Issues: #1213, #1214, PR #1206, PR #1218

## Context

Each app has a design canvas of its own, named in its design-project document
(`apps/*/docs/*design-project.md`), and all of them draw from one design system. The designer
agent (log 0069) read its own canvas and the system, never another app's canvas, and
"consistency" meant the neighbouring screens of one canvas. `/ask-design` briefed only that canvas,
and `/ask-copy` grepped only that app for what it already says.

The cost showed up as one mistake made several times. A long address had to break inside a
Callout, a Toast and a dialog in Publikace (`ed8030d4`), then wrap in the sign-in card (PR #1206),
and then the panel's foot ran out of room for a long e-mail (#1213) in every canvas that draws it.
Each fix was found anew, in one place at a time.

The code side was already settled: a generic component goes into `packages/ui` from the start
(log 0101), and server code moves into `packages/server-kit` when a second app needs it
(log 0103). What was missing was the same habit in the design loop and the copy loop.

## Outcome

- **The designer looks at how the other canvases solve the same thing** before drawing. The
  design-project documents are the list of canvases and say which screen cutter reads each. The
  designer searches their saved pages for the pattern and cuts only the screens that hit, without
  reading whole canvases. It never writes there.
- **A pattern a second app needs goes into the design system** with the edge cases its canvases
  met, rather than being drawn again. The other canvas keeps its drawing until its app asks.
  The answer names it, and `/ask-design check` turns it into an issue for that app, or says why it
  needs none, because the answer itself is retired later.
- **Settled wording is the draft:** what another app's code ships, or what another canvas took
  through the copywriter. A canvas's working copy is not settled.
- **`/ask-design` puts the other apps' drawings and code in the brief** as facts, under _Co už
  design říká_ and _Dnes_, so the designer has the evidence. What to do with it stays the
  designer's call.
- **`/ask-copy` greps every app and `packages/ui`** for what is already said for the same thing,
  and quotes it in the thread, since the copywriter cannot read files.
- **Root `AGENTS.md` states the code side in one place**: a generic component goes into
  `packages/ui` from the start, and code written for one app moves into a package when a second
  Remix app needs it, never copied.

## What follows

- #1214 (the waiting mark on _Poslat znovu_) is the first case the code rule decides. Publikace's
  pending-actions island sits on Publikace's own page-change runtime, so its plan weighs moving
  that runtime with it against a smaller mark of Účty's own.
- Searching other canvases costs tokens on every design question. If the answers show it rarely
  finds anything, narrow it to components and states.
- The web cannot import `packages/ui` (React Router, not Remix). For the web, the habit stops at
  the design system and the wording.
- The rules live in [.claude/agents/ux-designer.md](../../.claude/agents/ux-designer.md),
  [.agents/skills/ask-design/SKILL.md](../../.agents/skills/ask-design/SKILL.md) and
  [.agents/skills/ask-copy/SKILL.md](../../.agents/skills/ask-copy/SKILL.md).

## Turned down

- **Reading every canvas in full** on each question: a canvas runs to tens of thousands of
  tokens, and a search for the pattern finds the same screens.
- **Letting the designer fix another app's canvas** in the same pass: a canvas is changed by its
  own app's questions, and an unasked redraw is answered against nobody's brief.
- **Moving code written for one app into a package on first use**: one app cannot show what of
  it is generic. A component generic from the start is a different case, and log 0101 already
  puts it in `packages/ui`.
