---
name: run-issues
description: Run an epic, or several independent issues, from one top session that only directs — read where every issue stands, pick what can run side by side, check it against the limits, start a session for each on the user's yes, and take the next step when one reports. Use when an epic is to be worked through, when several issues should run at once, or when a top session needs to know what to start next.
argument-hint: [epic-number | issue-number issue-number …]
allowed-tools: Bash(gh issue view:*), Bash(gh issue list:*), Bash(gh pr view:*), Bash(gh pr list:*), Bash(gh api repos/{owner}/{repo}/issues/*), Bash(git worktree list:*), Bash(git branch:*), Bash(git status:*), Bash(git fetch:*), Bash(git diff --name-only:*), Bash(git merge-base:*), Bash(git log:*), Bash(ls:*)
---

## The epic, or the issues

`$ARGUMENTS`

## Working tree of this checkout

!`git status --short --branch`

## Open PRs, with their bases

!`gh pr list --state open --json number,title,isDraft,headRefName,baseRefName --template '{{range .}}{{.number}}  {{.headRefName}} → {{.baseRefName}}  {{if .isDraft}}(draft) {{end}}{{.title}}{{"\n"}}{{end}}'`

## Worktrees

!`git worktree list`

## Task

You are the **top session** above the issue pipeline. Each issue goes through `/plan-issue` →
`/implement-issue` → `/ship-issue` in a session of its own; you decide what runs, in what order,
and what comes next.

**Read the limits first**: [docs/\_workflow-skills.md](../../../docs/_workflow-skills.md) § Several
issues at once, whole. They live and change there, so this skill names each one without its number.
When the section is not there, stop and say so.

**You read no code, write none and plan nothing.** Issue texts, plans' file lists, branch names,
`git diff --name-only` and PR states are what you work from. When a question needs a file opened,
it belongs to the session of that issue.

**Where it runs.** Starting sessions needs the desktop app (`mcp__ccd_session__start_session`; it
may be deferred, load it through ToolSearch). Where it does not exist (the CLI, a cloud session),
do Phases 1 and 2 and print the commands to run by hand instead of Phase 3.

**Session title.** Rename this session (`self`, `mcp__ccd_session_mgmt__set_session_title`) to
`Epic #<number> <its title in a few words>`, or `Issues #<a>, #<b>`. Skip it where the tool does
not exist.

No argument → ask for the epic or the issues, and stop. Do not pick them: that is `/next-issue`.

### Phase 1 — Where everything stands

1. **`git fetch origin --prune`** first, so a merge done elsewhere counts.
2. **List the issues.** One number: read it and its sub-issues
   (`gh api repos/{owner}/{repo}/issues/<n>/sub_issues --paginate --jq '.[] | "\(.number) \(.state) \(.title)"'`).
   One with sub-issues is an epic: read its text for the decided order and the rules every part
   keeps. One without is a single issue: say it needs no top session, name `/plan-issue <n>`, and
   stop. Several numbers: those issues.
3. **Read each open issue** for its app, what it _Waits on_ and what is _Not in scope_.
4. **Look for another top session** (`mcp__ccd_session_mgmt__list_sessions`): one that is not this
   one and whose title names the epic, or that started the sessions of its issues (`nestedUnder`,
   `startedBy`). Two top sessions start the same issue twice, so with one there, report and stop
   at the gate, link it, and go on only when the user says this session takes over.
5. **Find the work already under way.** A branch counts by the head of its PR or by what
   `git worktree list` shows checked out. A local branch that only carries the number proves
   nothing: the app leaves its own `claude/…` branch behind when a session moves to a feature
   branch, and `list_sessions` may still name that one.
6. **Say what each of those sessions is doing**: `working`, or `needs_input`, which waits for the
   user and goes to the top of the report. An idle one with no PR has stopped for a reason the
   list does not show: read its last message (`mcp__ccd_session_mgmt__list_events`, the end only)
   and say it in a few words. `live` only means its process is held, finished sessions too.

Give each issue one state:

| State         | When                                                                        |
| ------------- | --------------------------------------------------------------------------- |
| **done**      | closed                                                                      |
| **in review** | it has an open PR                                                           |
| **building**  | a branch with commits of its own, or a session at work, and no PR           |
| **by hand**   | the user's own steps (a release, a console, a script to retire), no session |
| **waiting**   | on another issue, a release or somebody's answer; say which                 |
| **ready**     | none of these: a session could start on it now                              |

A step by hand that is unblocked goes to what waits for the user, with its date when it has one.

### Phase 2 — What may start

**Count the stack first.** Two branches stand on each other when their common commit is not on
`dev` yet:

```sh
git merge-base --is-ancestor "$(git merge-base <branch-a> <branch-b>)" origin/dev \
  && echo independent || echo stacked
```

Compare every pair of unmerged branches of the work under way. Ask whether they share unmerged
commits, never whether one contains the other: a branch that got one more fix is no longer
contained in the one above it, and still carries it.

**Hold the work under way against every limit**, whether anything is ready or not:

1. **Sessions at once.** Count the issues building or in review, whichever session started them,
   not only yours. A PR held on purpose, with no session working on it, does not count here; its
   files still do in 3 and 4.
2. **The stack.** The longest chain of unmerged branches standing on each other.
3. **Shared code.** How many change what every app shares, open PRs included. A stacked branch is
   measured from the branch below it (`git diff --name-only <below>...<branch>`), or it would
   answer for changes it only carries.
4. **The same files.** `git diff --name-only origin/dev...<branch>` for each, and what two
   branches that do not stand on each other both change, with any two work-log entries that took
   the same number. This breaks no limit by itself; it decides the order of landing.

**A broken limit starts nothing.** Name every one that is broken, by how much, and which branches
have to land before it holds again; one landing seldom mends them all. That is a complete result:
do not look for something small to start beside it.

**With every limit kept**, take the ready issues in the epic's order, or by Priority, and let one
start only if all of them still hold with it. Its files are the ones its plan or its text names.
Two issues of one application count as overlapping unless their files say otherwise, and so does
an issue whose files cannot be told: say that is why it waits.

**The order of landing**: a stack from its lowest branch up; between branches that do not stand
on each other, the green PR first, then the one most others wait for. A branch without a PR is in
the order too, named as not ready to land.

### 🛑 Gate — The user picks

Report on one screen: the state of each issue in a line, what waits for the user now, the order
of landing, and what may start with the reason. Then ask with `AskUserQuestion`: start what you
recommend, start less, or nothing yet. The question names the issues, since the report may not be
on the user's screen. With nothing to start, ask nothing about starting.

A yes covers the issues it names, once. The next round is asked again.

### Phase 3 — Clean up, then start

**In this order, never in one batch.** The app can give a new session the folder a finished one
left, and a clean-up that runs after the start then deletes it under the running session.

1. **Finished sessions.** For an issue that is done, with nothing uncommitted in its worktree and
   its PR merged, offer to archive its session, which removes the worktree. Say that files Git
   ignores there (a local database, `.env`) go with it. A worktree with uncommitted or unmerged
   work is named and left alone.
2. **Look that the folder is gone** (`git worktree list`, `ls .claude/worktrees`).
3. **Bring `dev` up to date**: on `dev` with a clean tree, `git pull --ff-only`. Otherwise leave
   this checkout as it is and say so; the brief then tells the session to start from
   `origin/dev`.
4. **Start one session per issue** with `start_session`: `initiation` "user_asked", `context`
   "fresh", `use_worktree` true, titled `#<number> <the issue's title in a few words>`. A stacked
   one takes the branch below it as `source_branch`. Pick the effort by the work and say it in a
   line: high for data, sign-in, concurrency, e-mails or a migration; medium for an ordinary
   screen on existing parts; a cheaper model for mechanical work a check proves.

**The brief** says what the issue does not, and nothing the skills already say:

- the issue, its epic, and the skills to run: `/plan-issue <n>`, `/implement-issue <n>`,
  `/ship-issue <n>`, then `/next-issue` for the aftermath, without picking the next issue: that
  is this session's;
- that the plan and the merge are the user's yes, asked in that session;
- what runs beside it: the other issues, their branches and the files to keep out of. When it
  cannot keep out of them, it stops and says so instead of editing them;
- the port for its fake when another session runs the same app's;
- what its last report holds: the PR, merged or what it waits on, and what was not verified.

### Phase 4 — When a session reports

A report is that session's word. Read the PR's state in one call
(`gh pr view <n> --json state,mergedAt,mergeable,isDraft,statusCheckRollup`) and believe the
rest: no second typecheck, test run or reading of the diff. Look further only at what the report
says was not verified, or what contradicts something you know.

- **Waiting for the user** → name the session with its link and what it asks. Do not answer for
  the user, and do not do its work here.
- **Merged** → check that the issue closed and is ticked in the epic, then tell each session
  still building whose files the merge touched, or whose branch stood on it, to rebase
  (`SendMessage`). A stacked branch moves as
  [docs/\_branching-model.md](../../../docs/_branching-model.md) § Stacked PRs says. Then go back
  to Phase 1.
- **Stopped or failed** → say why in a sentence and what it needs. A second session for the same
  issue starts only when the first one is closed.

**One PR lands at a time**, in the order the gate named, each on the user's yes in its own
session. Two merged together leave the second one's checks speaking about a `dev` that is gone.

**When the epic's last issue closes**, go through its _Done when_, tick what the merges
verified, name what they did not, and offer to close it. The decision is the user's.

**Every round ends the same way**, one that starts nothing too: a short numbered list of what is
open, most important first. The step that unblocks the most, what else waits for the user, what
is running, and what starts next and after what.
