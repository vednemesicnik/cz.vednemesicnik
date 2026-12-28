# The design project

The design that decides this app lives in two artifacts on claude.ai, reached through the
`Artifact` tool. `/ask-design` is the loop that puts questions to them and reads the answers back,
and the `ux-designer` agent answers them.

**This canvas is not yet in the format the other apps' canvases use, and #1945 brings it there.**
Until then its files, its anchors and the script that cuts it are its own, and this document
describes them as they are.

| What              | Artifact                                          | Holds                                                                                                                     |
| ----------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **App project**   | https://claude.ai/artifact/4GHfR4h3ssAAnw3wgfmDLf | _Fakturace._ — the screens (`21 Vytvoření faktury.dc.html` and the rest), the component specs, `questions/`               |
| **Design system** | https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD | _cz.vednemesicnik design system_ — tokens and components (`tokens/`, `components/`, `guidelines/`), shared with every app |

Each artifact keeps its content under `project/`. Paths in this document and in the skills are
relative to that folder unless they say otherwise; the tool wants the whole path
(`project/questions/_index.json`).

**The design system is the magazine's, not this app's.** The administration of `cz.vednemesicnik`
and the other Remix apps draw from it too, so a token or a component changed there changes them all.
Every document loads the system from the canvas's own copy, `_ds/cz-vednemesicnik-design-system-4b484003-…/`. The
component specs (`03 Základ a vstupy` to `07 Vystavení a historie`) point into the system instead
of drawing, and keep only the rules of use that are Fakturace's. **The connection runs both ways:**
whatever Fakturace needs and the system lacks is added to the system — the parts of the printed
invoice included — rather than kept as a second one here.

Two files in `_most/` belong to the drawings and never to the code. `zaklad.css` is loaded by
every document: `box-sizing: border-box`, the page's base type and the rule that a number never
breaks inside itself. `broadsheet-tridy.css` keeps the class names of an older design system working
on this one's tokens for the screens not yet redrawn, and a document that no longer uses them does
not link it.

## The designer

Artifacts have no chat of their own, so [.claude/agents/ux-designer.md](../../../.claude/agents/ux-designer.md)
does the design work: it takes a brief, decides the UX, draws and publishes. Nobody pastes a
prompt anywhere. The session that asked writes the brief under `questions/` and checks the result;
the screens, the component specs and the tokens are the agent's.

A chat kept its history and an agent starts empty, so what it should know stands in its file, in
this document and in the design documents' dated notes.

**A change to the design system goes in the source and in every `_ds/` copy that loads it** — each
app's canvas carries one. In each `_ds_bundle.js` only the changed
component's block is replaced, with its hash in the `@ds-bundle` header: the first 12 hex
characters of the source file's SHA-256. Nobody has rebuilt a whole bundle yet.

## Documents

One document per screen or topic, named in Czech and numbered by area as the magazine's are: `00`
Flow, `01`–`07` tokens and component specs, `10`–`12` access and settings, `20`–`27` the invoice,
`30`–`31` sending, `40` the customer, `90`–`92` what belongs to no one screen. A document split off
another keeps its parent's number (`23 Obrazovka faktury - historie a verze`).
`92 Rejstřík kotev.dc.html` (`10d`) holds every anchor and the old → new name of every document
that was renamed or split. Every screen has an **anchor**
(`5a`, `7g`, …) that never gets renumbered, and notes with dated decisions. `00 Flow` is the one
scenario index; the magazine's project dropped its own as a dead end, and nothing here adds to it.

`app/design-anchors.test.ts` checks every anchor the code cites against its own copy of `10d`.

## Reading a screen cheaply

**Read in the main session or in `ux-designer`, never in another subagent:** the reviewing and
exploring agents have no `Artifact` tool. `Artifact` with `action: "list"`, `scope: "files"` and
the `url` lists the files; `action: "read"` with `path`, or `paths` for several in one call, saves
each under `<scratchpad>/artifact-files/<id>/` at its published path and says where. Only a small
text file also comes back in the result.

The script is Fakturace's own, since the repository's cuts the other canvases' format. Run it here in
`apps/fakturace`, or from the root as `pnpm -s fakturace:design:screen`, with the file's whole path:

```sh
pnpm -s design:screen "<saved file>"                 # the screens it holds: id, notes, label
pnpm -s design:screen "<saved file>" 7g              # one screen as text, notes included
pnpm -s design:screen "<saved file>" 7g 9g --notes   # only their notes
pnpm -s design:screen "<saved file>" 7g --html       # the markup, for a grid or a style
pnpm -s design:screen "<saved file>" Popover         # a component card, by name or spec id
```

A screen is `<div class="dv-opt" id="7g">` and runs to the next screen or turn; its notes are the
`<p class="dv-note">` inside that span. A component card is `<div class="spec">`, named by its
`spec-nm`. `01 Primitiva a sémantika`, `00 Flow` and the design system's token files hold neither, so
the script prints nothing for them however much they carry: grep the saved file instead. A
document the script cannot cut is not a document missing its content.

**A saved file is as old as its last read.** Reading again overwrites it, and edits in the
artifact's editor save on their own, so read again before relying on a copy from earlier in the
session.

## Writing

The session that asks writes only under `questions/`, and `uploads/` for reference material the
user asked to hand over. The rest is the designer's. For either of them, first a `read` of just
the `url`, which prints the type's instructions and the version: a read with `path` does not
count as having seen the artifact, and without this one the publish is refused even when nobody
saved. Then read what you change and edit the saved copies. Keep that short, because a publish
sends a file whole. Then one `Artifact` publish, with `root` the saved folder and `files` holding
only what changed, `null` to delete:

```text
url:       the artifact
root:      <scratchpad>/artifact-files/<id>
file_path: <root>/project/compat.json     app project: read it too, send it unchanged
files:     { "project/questions/k7m2x9qa-question.md": "project/questions/k7m2x9qa-question.md",
             "project/questions/_index.json": "project/questions/_index.json",
             "project/questions/gone-answer.md": null }
```

`compat.json` carries the move's report, which is sent back exactly as it was read. In the design
system `file_path` is the file being written and `project/design-system.json` stays out of it.
Neither artifact takes `index.html`, `SKILL.md` or `artifact-type/` at its root; those belong to
the type. A publish refused because someone saved meanwhile: read the `url` and the files again
and redo the edit, once.

**The design system's `questions/` is the magazine's.** Fakturace's questions go to the app
project, even when the answer changes the system; the designer writes the system's change and
the answer stays beside the question.

## The questions index

`questions/` is `/ask-design`'s working folder. A question is named by an eight-character code:
`questions/<code>-question.md`, the answer `questions/<code>-answer.md`, and an optional
`questions/<code>-reply.md` when an answer needs a follow-up from a later session. Pairs asked
before the code keep their `<YYYY-MM-DD>-<slug>.md` and `<YYYY-MM-DD>-<slug>-odpoved.md` names,
because documents and issues cite them by that path.

**`questions/_index.json`** holds what retiring a pair needs to know, so that `tidy` reads one
small file instead of every answer. It is keyed by the pair's name — the code, or the older slug:

```json
{
  "k7m2x9qa": {
    "topic": "datum odpisu a platby, slib o roce",
    "asked": "2026-09-08",
    "for": [1945],
    "answered": "2026-09-08",
    "names": [1945],
    "wroteTo": [
      {
        "doc": "24 Platba a akce dokladu.dc.html",
        "screen": "7g",
        "witness": "Určuje měsíc, ve kterém se platba počítá jako zaplacená."
      }
    ]
  }
}
```

- **`topic`**, **`asked`**, **`for`**: what the question is about, when it was put, and the issues
  it was asked for. Written at upload; a slug-named pair has no `topic`, because its name already
  is one.
- **`answered`**, **`names`**: the answer's date, and every `#n` the answer mentions. Written at
  `check`, from the answer that step has already read.
- **`wroteTo`**: each document and screen the answer changed, with one **witness** — a short
  literal that stands in that screen _because of_ this decision. `tidy` greps for it instead of
  re-reading the answer. A change to the design system names the file instead
  (`"doc": "ds:components/core/Button.jsx"`) and a screen of `—`.

Only `/ask-design` writes it; the designer leaves it alone. Read it fresh before every write, and
confirm each witness with `pnpm design:screen` before keeping it.
