# The Design Project

The design that decides this app — public website and administration alike — lives in two
artifacts on claude.ai, reached through the `Artifact` tool. `/ask-design` is the loop that puts
questions to it and reads the answers back; the `ux-designer` agent answers them.

| What              | Artifact                                          | Holds                                                                                                                        |
| ----------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Design canvas** | https://claude.ai/artifact/YGatsPkvkCXp7DYyp64zs2 | _VDM_WEB_APP_ — the pages (`Main.dc.html` is `00 Úvod a mapa`), `navrh.css`, the design-system copy, `questions/`, `uploads/` |
| **Design system** | https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD | Tokens and **components** (`components/`, `tokens.json`, `guidelines/`)                                                      |

The canvas was made on 22 Dec 2026 in the format every app's canvas uses, out of an older one whose
type could not be changed in place (log 0182). The older one is kept as it was, and nothing is drawn
or asked there any more.

Each artifact keeps its content under `project/`. Paths in this document and in the skills are
relative to that folder unless they say otherwise; the tool wants the whole path
(`project/questions/_index.json`).

The canvas loads the design system from its own copy under
`project/ds/vednemsnkdesignsystem-4b4840/`. Components live in the design system, not in the
canvas's pages (decided 27 Sep 2026). A component a screen needs before the system has it is drawn
in the screen as a *candidate* and moves into the system later. **The copy is ahead of the system
in two components:** `ChipInput` (`focus`, `createNote`, suggestions with a description) and
`Pagination` (`noun-forms`). A refresh of the copy keeps those two blocks until the system has
them.

## The designer

Artifacts have no chat of their own, so `.claude/agents/ux-designer.md` does the design work: it
takes a brief, decides the UX, draws and publishes. Nobody pastes a prompt anywhere. The session
that asked writes the brief under `questions/` and checks the result; the screens, components and
tokens are the agent's. Log 0069 has the reasons.

A chat kept its history and an agent starts empty, so what it should know stands in its file, in
this document and in the design documents' dated notes. `ux-designer` is the repository's one
designer, for every application; the brief names this canvas and this document. For the
web it holds that **the gradient headline is the magazine's identity**: never offer a
single-colour variant.

The agent has changed the design system once, porting CopyButton (10 Nov 2026), in the
source and in the canvas's copy. In each `_ds_bundle.js` it replaced only that component's block and
its hash in the `@ds-bundle` header: the first 12 hex characters of the source file's SHA-256.
Running the bundle in node `vm` with the repo's React checks it: `__errors` stays empty. Nobody has
rebuilt a whole bundle yet.

## Pages

`Main.dc.html` holds the map, `00a`: every page, its file, its anchors and the part of the app it
draws. Read it first. Pages are numbered by area: `10`–`18` the public website, `20`–`29` the
administration, `07` the content-state × role × own/any matrix, `30` routing and error states,
`31`–`33` the administration on a wide screen and a phone and the focus ring, and
`Ukladani-a-potvrzeni.dc.html` when a form saves by itself and when it asks. A page that grew is
several files on one page of the canvas's menu (`22-Seznam-clanku.dc.html`,
`22-Seznam-clanku-filtry.dc.html`); a file's name has no spaces and no diacritics.

Every screen has an **anchor** (`22a`, `22b`, …) that never gets renumbered. A screen is a
`<section id="22a" class="sec">` with its label in `.ht`, a `URL` line and a drawing; its dated
decisions are in `.dec` blocks, its notes that do not print are `.anno`, and `--notes` below reads
nothing outside the two. That page chrome
lives in `project/navrh.css`. A new file gets its row in `00a` and its `boards` entry in
`project/canvas.json`. There is no `Flow` page — it was a dead end in the billing project.

## Reading a screen cheaply

**Read in the main session or in `ux-designer`, never in another subagent:** the reviewing and
exploring agents have no `Artifact` tool. `Artifact` with `action: "list"`, `scope: "files"` and
the `url` lists the files; `action: "read"` with `path`, or `paths` for several in one call, saves each under
`<scratchpad>/artifact-files/<id>/` at its published path and says where. Only a small text file
also comes back in the result. The screen cutter, `scripts/design-screen.ts`, is the repository's
and reads every app's canvas; run it from the root, or with `-w` in the app's folder:

```sh
pnpm -s design:screen "<saved file>"                  # the screens it holds: anchor, notes, label
pnpm -s design:screen "<saved file>" 22a              # one screen as text, notes included
pnpm -s design:screen "<saved file>" 22a 22b --notes  # only their notes
pnpm -s design:screen "<saved file>" 22a --html       # the markup
```

A file without anchored sections (tokens, component cards) prints nothing — grep the saved file.

**A saved file is as old as its last read.** Reading again overwrites it, and edits in the
artifact's editor save on their own, so read again before relying on a copy from earlier in the
session.

## Writing

The session that asks writes only under `questions/`, and `uploads/` for reference material the
user asked to hand over. The rest is the designer's. For either of them, first a `read` of just the
`url`, which prints the type's instructions and the version: a read with `path` does not count as having seen the artifact, and without this one the
publish is refused even when nobody saved. Then read what you change and edit the saved copies.
Keep that short, because a publish sends a file whole and `_index.json` has other writers. Then
one `Artifact` publish, with `root` the saved folder, `file_path` one changed file and `files` the
others, `null` to delete:

```text
url:       the canvas
root:      <scratchpad>/artifact-files/<id>
file_path: <root>/project/questions/k7m2x9qa-question.md
files:     { "project/questions/_index.json": "project/questions/_index.json",
             "project/questions/gone-answer.md": null }
```

`project/canvas.json` goes in only when the layout changes (a new file, a page, a moved board),
read again right before, with every other key kept. In the design system, whose
`questions/<code>-port.md` files are older ones that nothing adds to any more,
`project/design-system.json` stays out of it. Neither artifact takes `index.html`, `SKILL.md` or
`artifact-type/` at its root; those belong to the type. A publish refused because someone saved
meanwhile: read the `url` and the files again and redo the edit, once.

## `questions/`

`/ask-design`'s working folder. A question is named by an eight-character code:
`questions/<code>-question.md`, the answer `questions/<code>-answer.md`, and an optional
`questions/<code>-reply.md` when an answer needs a follow-up from a later session.

**`questions/_index.json`** holds, per code, what retiring a pair needs — for example:

```json
{
  "dj753f0j": {
    "topic": "22 · Seznam článků: otevřené otázky, schvalování, hromadné akce, rubriky",
    "asked": "2026-09-27",
    "for": [409],
    "answered": "2026-09-27",
    "names": [226],
    "wroteTo": [
      { "doc": "22-Seznam-clanku-vyber-a-ziva-zmena.dc.html", "screen": "22c", "witness": "potvrzuje dialogem" }
    ]
  }
}
```

- `topic`, `asked`, `for` — written at upload; `for` is the issues the question is asked for.
- `answered`, `names` — the answer's date and every `#n` it mentions, written at `check`.
- `wroteTo` — each document and screen the answer changed, with a **witness**: a short literal
  that stands in that screen because of this decision. `tidy` greps for it instead of re-reading
  the answer.

`/ask-design` keeps the index, and writes only under `questions/`. Older entries were sometimes
filled in by a design chat, and another session may have written too. Read it fresh before every
write, and confirm each witness with `pnpm design:screen` before keeping it.

## Uploaded material

`uploads/podklady/` holds the screenshots of the app as it was on 27 Sep 2026, `ROUTES.md`, the
logo, the pre-redesign tokens and a sample of the billing project's documents. It is reference
material for design; nothing in the code points at it. Where a screenshot named real people of the
newsroom, the names are covered.
