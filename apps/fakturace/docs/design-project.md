# The design project

The design that decides this app lives in two artifacts on claude.ai, reached through the
`Artifact` tool. `/ask-design` is the loop that puts questions to them and reads the answers back,
and the `ux-designer` agent answers them.

| What              | Artifact                                          | Holds                                                                                                                                         |
| ----------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Design canvas** | https://claude.ai/artifact/RBa5jSwM8xJRNSbzViKagJ | _VDM_FAKTURACE_APP_ — the pages (`Main.dc.html` is `00 Úvod a mapa`), `navrh.css`, `_most/`, the design-system copy, `questions/`, `uploads/` |
| **Design system** | https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD | _VDM_DESIGN_SYSTEM_ — tokens and components, shared with every app                                                                            |

The canvas was made on 29 Dec 2026 in the format every app's canvas uses, out of an older one whose
type could not be changed in place (log 0232). The older one, _Fakturace._
(https://claude.ai/artifact/4GHfR4h3ssAAnw3wgfmDLf), is the archive: kept as it was, and nothing is
drawn or asked there any more.

Each artifact keeps its content under `project/`. Paths in this document and in the skills are
relative to that folder unless they say otherwise; the tool wants the whole path
(`project/questions/_index.json`).

**The design system is the magazine's, not this app's.** The administration of `cz.vednemesicnik`
and the other Remix apps draw from it too, so a token or a component changed there changes them all.
Every page loads the system from the canvas's own copy, `ds/vednemsnkdesignsystem-4b4840/`. The
component specs (`03 Základ a vstupy` to `07 Vystavení a historie`) point into the system instead
of drawing, and keep only the rules of use that are Fakturace's. **The connection runs both ways:**
whatever Fakturace needs and the system lacks is added to the system — the parts of the printed
invoice included — rather than kept as a second one here.

## The bridge

Two files in `_most/` belong to the drawings and never to the code. `zaklad.css` is loaded by every
page: `box-sizing: border-box`, the page's base type and the rule that a number never breaks inside
itself. `broadsheet-tridy.css` keeps the class names of an older design system working on this one's
tokens for the screens not yet redrawn. A redrawn page draws with the system's components and drops
its link to the bridge, and the file goes with the last page that links it. `Main`, `21`, `23`, `24`,
`25-Opravny-doklad`, `27`, `30`, `31` and `90` to `92` still link it.

**A question that touches a page still on the bridge orders its redraw too**, in the brief's _Daná
rozhodnutí_: nobody redraws it unasked, and a page half on the system reads as finished. The answer
is read back with the bridge gone from every page it wrote to, which this shows in `project/`:

```sh
grep -l broadsheet-tridy *.dc.html
```

## The designer

Artifacts have no chat of their own, so [.claude/agents/ux-designer.md](../../../.claude/agents/ux-designer.md)
does the design work: it takes a brief, decides the UX, draws and publishes. Nobody pastes a
prompt anywhere. The session that asked writes the brief under `questions/` and checks the result;
the screens, the component specs and the tokens are the agent's.

A chat kept its history and an agent starts empty, so what it should know stands in its file, in
this document and in the design documents' dated notes.

**A change to the design system goes in the source and in every copy that loads it** — each
app's canvas carries one. In each `_ds_bundle.js` only the changed
component's block is replaced, with its hash in the `@ds-bundle` header: the first 12 hex
characters of the source file's SHA-256. Nobody has rebuilt a whole bundle yet.

## Pages

`Main.dc.html` holds the map, `00a`: every page, its screens, their addresses and the part of the app
they draw. Read it first. `00b` walks four scenarios through the screens, and `00c` holds the canvas's
rules.

`Panel.dc.html` is no page: it is the app's panel, once, and every screen that shows one imports it
with the item that is current.

One page per screen or topic, named in Czech and numbered by area as the magazine's are: `01`–`02`
the tokens as they stood before the shared system, a record kept because the code cites it, `03`–`07`
component specs, `10`–`13` access, settings and the error pages, `20`–`27` the invoice, `30`–`31` sending, `40` the
customer, `90`–`92` what belongs to no one screen. `20-Seznam-faktur-filtry` (`3j`) draws the list with
several filters, an example for later that nothing builds.

**A page has a title and a file.** The title is what the code, the documents and the issues cite
(`23 Obrazovka faktury - historie a verze`); the file is the same words without spaces and diacritics
(`23-Obrazovka-faktury-historie-a-verze.dc.html`). A page that grew is several files under one number
of the canvas's menu, and a file split off another keeps its parent's number.

Every screen has an **anchor** (`5a`, `7g`, …) that never gets renumbered. A screen is a
`<section id="7g" class="sec">` with its label in `.ht`, a `URL` line where it says one, and a drawing; its dated
decisions are in `.dec` blocks, its notes that do not print are `.anno`, and `--notes` below reads
nothing outside the two. A component spec is a section too, with its name for an anchor
(`linka-cekani`). That page chrome lives in `project/navrh.css`. A new file gets its row in `00a`, its
line in `10d` and its `boards` entry in `project/canvas.json`.

`92 Rejstřík kotev` (`10d`) holds every screen's anchor and the old → new name of every page that was
renamed or split. `1a`, `1b` and `3g` each stand in two pages, so a citation of them names the page.
`app/design-anchors.test.ts` checks every anchor the code cites against its own copy of `10d`.

## Reading a screen cheaply

**Read in the main session or in `ux-designer`, never in another subagent:** the reviewing and
exploring agents have no `Artifact` tool. `Artifact` with `action: "list"`, `scope: "files"` and
the `url` lists the files; `action: "read"` with `path`, or `paths` for several in one call, saves
each under `<scratchpad>/artifact-files/<id>/` at its published path and says where. Only a small
text file also comes back in the result. The screen cutter, `scripts/design-screen.ts`, is the
repository's and reads every app's canvas; run it from the root, or with `-w` here:

```sh
pnpm -s design:screen "<saved file>"                 # the screens it holds: anchor, notes, label
pnpm -s design:screen "<saved file>" 7g              # one screen as text, notes included
pnpm -s design:screen "<saved file>" 7g 7h --notes   # only their notes
pnpm -s design:screen "<saved file>" 7g --html       # the markup, for a grid or a style
pnpm -s design:screen "<saved file>" linka-cekani    # a component spec, by its anchor
```

**A saved file is as old as its last read.** Reading again overwrites it, and edits in the
artifact's editor save on their own, so read again before relying on a copy from earlier in the
session.

## Writing

The session that asks writes only under `questions/`, and `uploads/` for reference material the
user asked to hand over. The rest is the designer's. For either of them, first a `read` of just
the `url`, which prints the type's instructions and the version: a read with `path` does not
count as having seen the artifact, and without this one the publish is refused even when nobody
saved. Then read what you change and edit the saved copies. Keep that short, because a publish
sends a file whole. Then one `Artifact` publish, with `root` the saved folder, `file_path` one changed
file and `files` the others, `null` to delete:

```text
url:       the canvas
root:      <scratchpad>/artifact-files/<id>
file_path: <root>/project/questions/k7m2x9qa-question.md
files:     { "project/questions/_index.json": "project/questions/_index.json",
             "project/questions/gone-answer.md": null }
```

`project/canvas.json` goes in only when the layout changes (a new file, a page, a moved board),
read again right before, with every other key kept. In the design system
`project/design-system.json` stays out of it.
Neither artifact takes `index.html`, `SKILL.md` or `artifact-type/` at its root; those belong to
the type. A publish refused because someone saved meanwhile: read the `url` and the files again
and redo the edit, once.

**The design system's `questions/` is the magazine's.** Fakturace's questions go to the app's
canvas, even when the answer changes the system; the designer writes the system's change and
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
        "doc": "24-Platba-a-akce-dokladu.dc.html",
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
