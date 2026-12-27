---
name: ask-copy
description: Take the app's user-facing Czech through a copywriter — collect the strings with the context they need, open the question as a thread in the shared room, hand over the join prompt, and read the answer back from that thread, checked against the data model. Use when a screen's wording is in doubt, when new Czech UI text has to be written, when the copywriter's answer has come back and needs reading in, or when the drafts of settled threads need clearing out.
argument-hint: <screen, file or string — empty for this branch; "check" when the answer is back; "tidy" to retire the drafts of settled threads>
---

Put the app's Czech in front of somebody whose job is words, and bring back wording that is
plainer than what an engineer writes without stopping being true.

**This runs for every user-facing string, not only for a contested one.** A string nobody argued
about was still written while solving something else, by somebody thinking about the mechanism
rather than about the reader.

$ARGUMENTS names what to take: a screen, a file, one string, or — with no argument — every
user-facing string this branch adds or changes. `check` (or `--check`) means the answer is back:
skip to step 6. `tidy` means no question at all — skip to step 8.

**Session title.** In the Claude desktop app, rename this session (`self`,
`mcp__ccd_session_mgmt__set_session_title`) to `Copy: <the screen or strings in a few words>`.
The tool may be deferred: load it through ToolSearch. Where it does not exist (the CLI, a cloud
session), skip this.

**First decide which app the strings belong to**, by their files, and read that app's `AGENTS.md`
§ For the workflow skills → **Copy context**: its copy context document, and where its UI and
validation strings live. Below, `<copy context>` is that document and `apps/<app>` the app.

## The shape of this loop

The copywriter is a chat **in the shared room** (the MCP server `ai-dev-exchange`; from the
repository root its sources are `../../liborgabrhel/ai-dev-exchange` and the room
`../dev-exchange-room`), and a question travels as a **thread**: `ask_open` with `kind: "copy"`
starts it, `ask_reply` carries every turn, `ask_read` reads it back. The server must be running, and
the user's own Claude Code configuration must name it, with the token of the `claude-code`
participant: `claude mcp add --scope user --transport http ai-dev-exchange
http://127.0.0.1:48000/mcp --header "Authorization: Bearer …"`, run by the user, and under that
name, since the thread guard knows the room's tools by it. Without the `ask_*` tools this loop
cannot run — say so and stop.

**The copywriter has `ask_*` and nothing else. It cannot read any file** — not in this repository,
not in the room. A prompt that names a file buys a round trip in which it asks for the content.
And even if it one day could: **the room is the grant** — a participant is shown the room, outside
this repository on purpose, and nothing in here, `tmp/` included, is theirs to be pointed at.

**So the context rides in the thread.** The `<copy context>` document is the durable half of the
loop — terms, states, roles, surfaces, voice, the claims that are not true, and the answer shape —
and its **whole content goes into the opening turn**, above the question, in every thread. The
copy in a thread is a snapshot: a later fix to the document reaches an open thread only as a turn.

**`tmp/copy/` at the repository root is the drafting half** (gitignored): one
`<YYYY-MM-DD>-<slug>.md` per question and the join prompt `tmp/copy/join-room.md`. No
`-answer.md` — the record is the thread, and then the string in the code and in the drawing.

### Holding the watch is this side's job

**While the thread is open and somebody is in it, nothing else is done here.** A person or a chat
on the other side waits for every minute spent on the build, and the build can wait. A hook holds
to it (`scripts/thread-guard.ts`, root `AGENTS.md` § Claude Code Hooks): while they write, only
`ask_wait` goes through; once they have answered, only reading, checking, drafting in `tmp/copy/`,
`ask_reply` and `ask_close`. A refusal from it means a turn is owed: take it, and do not look for
a way around.

**When nobody answers for 30 minutes, ask the user** with `AskUserQuestion` whether to keep waiting
or close the thread. After that the work may go on, until the other side writes again.

**The tool call after `ask_reply` is `ask_wait` on that thread. Not the one after that.** An index
to upload, a commit, a report — all of it goes after the wait returns. A turn that asks something
back owes a watch; only `closed` ends it.

**The close is this side's too.** A turn that confirms and leaves nothing to ask back is answered
by `ask_close` as the very next call, with a resolution naming where the wording goes — this
branch's PR, or the `/ask-design` question that now carries it.

**Read the folder before writing.** `ask_reply` reports turns that landed while you composed one
turn too late. The thread's folder is named by date and topic, not by code, and `.ask` is
hidden: `ls ../dev-exchange-room/.ask/copy/*<slug>*/` says whose the last file is; `cat` the turns
you have not seen instead of `ask_read`-ing the whole thread again.

## 1. Collect the strings

With no argument, the net is the branch:

```sh
git diff dev...HEAD -- apps/<app>/app ':!*.test.*' ':!*.stories.*' | grep '^+' | grep -v '^+++' \
  | grep '[áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]' | grep -vE '^\+\s*(\*|//|/\*)'
```

It is a net, not an answer: it catches comments and fixtures and misses Czech without a diacritic
(_Uložit_, _Zpět_). Open the files it points at and take the strings around them — a label is
judged against its neighbours. The **Copy context** item says where the validation messages live.

## 2. Give each string what a copywriter cannot guess

The `<copy context>` document carries what is true of every string — **do not repeat it**. The
prompt owes what is true of _these_ strings:

- **Where it sits** — which control, what is above and below, label or note or button.
- **Which surface** — one of those the copy context document names.
- **What it competes with for length.**
- **When it appears** — always, or only after a failure, or only for one state or role.
- **Terms at stake** the copy context document does not list.
- **What the apps already say for the same thing elsewhere** — this app, the other apps
  (`apps/*/app`) and the shared components (`packages/ui`). Grep them all and quote the wording
  with where it stands: consistency beats novelty, and a wording another app's code ships, or
  that went through the copywriter, is the candidate to beat. A canvas's working copy is not. The copywriter cannot read those files, so the thread has to carry it.

## 3. State what makes _this_ wording false

The failures worth preventing are fluent sentences that claim something the app does not do. Write
the facts this string has to survive — what the app knows here, what it does not, what happens
next — **from the code, not from the string being replaced**. The copy context document lists the
claims that have already gone wrong in this app.

**No real data leaves this repository.** Fictional names, `vednemesicnik.test` for the newsroom
and `external.test` for everybody outside it, nothing from the database or `.env`.

## 4. Ask for the right shape of answer

The shape is in the copy context document. Say it again only when this question needs something
else: a character budget, one candidate, a wording that must match a sibling string.

## 5. Hand it over

**Open the thread only when you can stay with it**: the facts an answer may ask about are read, and
no step of the build is half done.

**Open the thread, context first.** Draft the question in `tmp/copy/<YYYY-MM-DD>-<slug>.md`
(create the folder), then `ask_open` with `kind: "copy"`, a short topic, and a body that is **the
whole of the `<copy context>` document, then the question**. The body must stand alone.

**Then the join prompt.** Copy [join-room-template.md](join-room-template.md) to
`tmp/copy/join-room.md` if it is not there, and set its first line to the new thread's code and
topic. Add a per-thread note when the question is not the ordinary case — a string a design
drawing carries needs an **argument**, not just a better sentence; a claim about the code you
inferred rather than read is **marked as yours to disagree with**.

**Ask before the clipboard is written**, with `AskUserQuestion`: the thread's code and topic, and
**the effort level to pick in the copywriter's chat** with a one-line reason — **medium** for a
few strings on one screen, **high** for a whole screen or document, or for a drawn string that
needs an argument against the drawing. The clipboard may hold something of the user's, so `pbcopy`
runs only after a yes. After a no, say that the prompt waits in `tmp/copy/join-room.md` and skip to
the question about the paste.

Then put it there **with exactly these commands**. This shell has no locale, so a bare `pbcopy`
puts garbled Czech into the clipboard, and a bare `pbpaste` hides it by garbling it back. Force
UTF-8 on **both** ends, and check the thread code survived, which the first lines alone cannot
show:

```sh
LC_ALL=cs_CZ.UTF-8 pbcopy < tmp/copy/join-room.md
LC_ALL=cs_CZ.UTF-8 pbpaste | head -5
LC_ALL=cs_CZ.UTF-8 pbpaste | grep <thread-id>
```

**Then ask for the paste**, with a second `AskUserQuestion` as the very next call (the thread's
code and topic in the question): a plain report does not reach someone working on something else,
a question does. Only once it is confirmed, **call `ask_wait` on the thread**.

Both questions are asked every time, also in the middle of `/implement-issue` or `/ship-issue` and
while other work goes on. Neither a note in a report nor a wait on the thread stands in for one.

**The thread is open until this side closes it, and while it is open nothing else is done.** The
answer is read and weighed as it comes (§ 6), and the choice ends with `ask_close`, before the string
goes into the code.

## 6. `check` — what comes back is a proposal, not a decision

`ask_list` with `kind: "copy"` and `state: "mine"`, then read the thread including your own
opening turn. Before anything reaches a source file:

1. **Check every claim against the code**, not against how good it sounds. Grep every noun that
   names a thing.
2. **Check the terms survived** against the copy context document. A term the answer challenged
   **by name** is a question back — answer it rather than overrule it.
3. **Check it still fits** — length, neighbours, the state it appears in.
4. **Fix what the copy context document got wrong** in the same branch.
5. **Say which candidate you would take and why**, then take it.

When something is missing, `ask_reply` on the same thread rather than a guess. Once the choice is
made and said, `ask_close` — before the string lands in a source file — and reset the thread line
of `tmp/copy/join-room.md` right then: a join prompt naming a closed thread sends the copywriter
somewhere with nothing to do.

## 7. Land it, and route what is not ours

- **A string drawn in a design document is design's** — the legend makes unmarked text a
  constant. Carry the new wording to `/ask-design` with the reasoning, so the drawing and the code
  change together.
- **A string no drawing carries** — most validation sentences and notes — is ours. Change it and
  say in the PR that it went through this loop.

## 8. `tidy` — retire what is settled

What `tidy` retires is the drafts in `tmp/copy/`. A thread still open here is a finding — close it
and say so. A draft is retirable only when its thread is `closed` **and** the settled wording is
in the app:

```sh
grep -rn "<the accepted wording>" apps/<app>/app --include='*.ts' --include='*.tsx' | grep -v test
```

No hit, no retirement — unless step 7 routed it to `/ask-design`; then name that question. Report
what was retired and what stayed, with the reason for each. Never retire the draft of a thread
this loop is still waiting on.
