# 0232. Fakturace's canvas moved with its bridge and its token record, and left real details behind

- Date: 2026-12-29
- Issues: #1945, #1602

## Context

Fakturace's design canvas was the last one in the format it was migrated from, as the web's was
before #1657 ([0182](0182-every-app-draws-in-one-canvas-format-named-vdm-app-and-one-cutter-reads-them-all.md)).
The format belongs to the artifact's type and cannot be changed in place. Its copy of the design
system was from 14 November 2026.

Three things had no counterpart in the web's move. 26 of the 35 documents draw with the classes of a
retired design system through a bridge stylesheet. `01` and `02` record the tokens as they stood before
the shared system. And one upload and the scraps held the association's real company and account number.

## Outcome

`VDM_FAKTURACE_APP` (https://claude.ai/artifact/RBa5jSwM8xJRNSbzViKagJ) holds the same 35 documents,
drawings, decisions and questions, converted by a script, on the design system's current copy. Every
anchor kept its name. A page keeps its title, which the code cites, and its file has an ASCII name.

- **The bridge came along** (`_most/broadsheet-tridy.css`) and goes with the last page that links it.
- **`01` and `02` came along as a record**, last in the menu: the code cites their sections, and the
  design system holds the values in force.
- **The upload and the scraps stayed behind**, since no document loads them, and the invoice drawn in
  `27 Doklad` has the invented address of the app's fixtures in place of the real street.

The app's own screen cutter is gone; `pnpm design:screen` reads this canvas too.

## What follows

- The move was compared twice: on the old copy of the system the drawings are the same, and on the
  current one they differ only where the system changed, above all in the darker violet of the
  primary button.
- Redrawing a page means drawing it with the system's components and dropping its link to the bridge.
- The old canvas, _Fakturace._, is the archive. Older log entries and issues name its files
  (`24 Platba a akce dokladu.dc.html`); the title and the anchors are the same.

## Turned down

- **Leaving `01` and `02` in the archive** — the code's citations of them would lead nowhere.
- **Redrawing in the same step** — nobody could then tell a change from a mistake of the conversion.
