# 0182. Every app draws in one canvas format, named VDM_…_APP, and one cutter reads them all

- Date: 2026-12-22
- Issues: #1657

## Context

The web's design canvas came out of Claude Design in November 2026 as a _Migrated Design_: no
`Main`, no `canvas.json`, a `compat.json` in its place, its own `_ds/` layout of the design system,
file names with spaces and diacritics, and page chrome written into every element. The canvases
made since (Publikace, Žádosti, Schůzky, Úkoly, Portál) are of the type _Design_ and share their
page chrome. The repository therefore kept two screen cutters, one per markup, and whoever compared
two apps had to know which one reads which canvas.

An artifact's type is fixed when it is made. The editor's _Convert to Design_ makes a new canvas
out of one page only, which would have been one canvas for each of the 52 pages.

## Outcome

The web has a new canvas of the type _Design_, converted by a script out of the old one: the same
drawings and wording, the same anchors, the dated decisions, `questions/` and `uploads/`, with a
map in `Main.dc.html` (`00a`). The old canvas stays as it was, unused, at
https://claude.ai/artifact/7KtBFBnBegdW3NePnmYCL2.

Every app's canvas is titled `VDM_`, the application and `_APP`: `VDM_WEB_APP`,
`VDM_PUBLIKACE_APP`, `VDM_ZADOSTI_APP`, `VDM_SCHUZKY_APP`, `VDM_UKOLY_APP`, `VDM_PORTAL_APP`.

One screen cutter, `scripts/design-screen.ts` at the root, reads them all
(`pnpm -s design:screen`).

## What follows

- A new app's canvas starts from `navrh.css` and takes a title of the same shape; its pages then
  need no parser of their own.
- Issues, pull requests and older log entries name the web's pages by their old names
  (`22 Seznam článků`) and the old link. The anchors are the same, and the map says which file holds
  one.
- Where a screenshot under `uploads/` named real people of the newsroom, the new canvas has it with
  the names covered.
- The canvas's copy of the design system is ahead of the system in `ChipInput` and `Pagination`
  ([_design-project.md](../../apps/web/docs/_design-project.md)).

## Turned down

- **Convert to Design in the editor** — it carries over a single page.
- **Leaving the old format and teaching the cutter both markups** — the copies of the page chrome
  and of the design system would keep drifting from the ones the other canvases share.
