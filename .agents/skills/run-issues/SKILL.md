---
name: run-issues
description: Run a GitHub project, an epic, or several independent issues, from one top session that only directs — read where every issue stands, pick what can run side by side, check it against the limits, start a session for each on the user's yes, and take the next step when one reports. Use when a project's or an epic's issues are to be worked through, when several issues should run at once, or when a top session needs to know what to start next.
argument-hint: [project-title | epic-number | issue-number issue-number …]
allowed-tools: Bash(gh issue view:*), Bash(gh issue list:*), Bash(gh pr view:*), Bash(gh pr list:*), Bash(gh project list:*), Bash(gh api repos/{owner}/{repo}/issues/*), Bash(git worktree list:*), Bash(git branch:*), Bash(git status:*), Bash(git fetch:*), Bash(git diff --name-only:*), Bash(git merge-base:*), Bash(git log:*), Bash(git -C * status *), Bash(git -C * rev-parse *), Bash(ls:*)
---

## The project, the epic, or the issues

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
`Projekt <title>` (in Czech, the project's title as GitHub has it), `Epic #<number> <its title in a
few words>`, or `Issues #<a>, #<b>`. Skip it where the tool does not exist.

No argument → ask for the project, the epic or the issues, and stop. Do not pick them: that is
`/next-issue`.

### Phase 1 — Where everything stands

1. **`git fetch origin --prune`** first, so a merge done elsewhere counts.
2. **List the issues.** A bare number is always an issue. A project is named by its title in any
   case, by `project <n>` or by its link; `gh project list --owner vednemesicnik` gives titles and
   numbers. When none or more than one matches, name the projects there are and stop.

   **A project**: its open issues, each with its open parent, its parts and its projects:

   ```sh
   gh issue list --search "project:vednemesicnik/<n>" --limit 500 \
     --json number,title,createdAt,parent,subIssuesSummary,projectItems \
     --jq 'sort_by(.createdAt) | .[] | "\(.number) parent:\(if .parent.state == "OPEN" then .parent.number else "none" end) parts:\(.subIssuesSummary.total) [\([.projectItems[].title] | join(", "))] \(.title)"'
   ```

   Yours are the issues with no open parent and no parts. The rest belongs to epics: follow each
   open parent up to the topmost one, listed in the project or not. Each topmost issue gets one
   line in the report, and all its parts are left to its own top session (4).

   The board holds no priority: read Priority and Effort of yours with
   `gh api repos/{owner}/{repo}/issues/<number>/issue-field-values`, as
   [docs/\_workflow-skills.md](../../../docs/_workflow-skills.md) § Priority and effort shows.

   **One number**: read it and its sub-issues, each with how many of its own it has:

   ```sh
   gh api repos/{owner}/{repo}/issues/<n>/sub_issues --paginate \
     --jq '.[] | "\(.number) \(.state) \(.sub_issues_summary.total) \(.title)"'
   ```

   With sub-issues it is an epic: read its text for the decided order and the rules every part
   keeps. An open sub-issue that has its own was split by its plan: list those the same way and
   give states to them, never to the split parent, which nobody builds. Without any it is a single
   issue: say it needs no top session, name `/plan-issue <n>`, and
   stop. **Several numbers**: those issues.
3. **Read each open issue** (of a project, only yours) for its app, what it _Waits on_ and what is
   _Not in scope_.
4. **Look for another top session** (`mcp__ccd_session_mgmt__list_sessions`, only those whose `cwd`
   is in this repository): one that is not this one and whose title names the same project or epic,
   or, for an epic or a list of issues, that started the sessions of its issues (`nestedUnder`,
   `startedBy`). Two top sessions start the same issue twice, so with one there, report and stop
   at the gate, link it, and go on only when the user says this session takes over.

   A project's session beside an epic's is how it is meant to be, and stops neither. From a
   project's session, link the top session of each epic in its line; for an epic without one,
   propose one at the gate and never run its parts from here. An issue of yours that another top
   session started or names in its title, as one in two projects can be, is that session's: report
   it with the link and leave it out of what may start.
5. **Find the work already under way**, in the whole repository and not only in your issues, since
   the limits count across every top session. A branch counts by the head of its PR or by what
   `git worktree list` shows checked out. A local branch that only carries the number proves
   nothing: the app leaves its own `claude/…` branch behind when a session moves to a feature
   branch, and `list_sessions` may still name that one. An unarchived session
   of this repository titled `#<number> …` whose issue is open and has no PR counts as building
   even without a commit, waiting for its plan's approval too. One that step 6 shows has stopped
   for good does not: name it for the user to archive.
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

**Count the stack first.** List what each unmerged branch of the work under way carries:

```sh
git log --oneline origin/dev..<branch>
```

Two branches stand on each other when both lists hold the same commit, **by its subject, not its
hash**, or one holds a commit of the other's issue: a branch rebased or amended under the one above
it leaves its old commits there, and `git merge-base` can then call the two independent. The newest
commit of the lower branch in the upper one's list is the upper one's **base**.

**The files of an issue under way** are three lists together, because a session commits only once
its gates pass and its branch looks empty until then:

- the commits: `git diff --name-only origin/dev...<branch>`, and for a stacked branch
  `<its base>...<branch>`, or it would answer for changes it only carries;
- what is not committed yet: `git -C <worktree> status --short`;
- what its plan names (`~/.claude/plans/plan-issue-<n>-*.md`), or its text before there is a plan.

When none of them tells, treat the issue as overlapping with every other of its application.

**Hold the work under way against every limit**, whether anything is ready or not:

1. **Sessions at once.** Count the issues building or in review, whichever session started them,
   not only yours. A PR held on purpose, with no session working on it, does not count here; its
   files still do in 3 and 4.
2. **The stack.** The longest chain of unmerged branches standing on each other.
3. **Shared code.** How many change what every app shares, open PRs included.
4. **The same files.** What two branches that do not stand on each other both change, with any two
   work-log entries that took the same number. This breaks no limit by itself; it decides the
   order of landing.

**A broken limit starts no issue.** Name every one that is broken, by how much, and which branches
have to land before it holds again; one landing seldom mends them all. That is a complete result:
do not look for something small to start beside it.

**With every limit kept**, take the ready issues in the epic's order, or by Priority and then
age, and let one start only if all of them still hold with it.

**Inside an epic they go one after another.** An issue is ready to start only when no other issue
of the same epic is building or in review, different files or not. When it cannot wait, propose it
as **stacked** on that branch, within the stack's limit, and have the gate ask for that by name.

Between issues of different epics, or of none, the files decide: the ones a plan or a text names.
Two issues of one application count as overlapping unless their files say otherwise, and so does
an issue whose files cannot be told: say that is why it waits.

**The order of landing**: a stack from its lowest branch up; between branches that do not stand
on each other, the green PR first, then the one most others wait for. A branch without a PR is in
the order too, named as not ready to land.

### 🛑 Gate — The user picks

Report on one screen: the state of each issue in a line, what waits for the user now, the order
of landing, and what may start with the reason. Then ask with `AskUserQuestion`: start what you
recommend, start less, or nothing yet. The question names the issues, since the report may not be
on the user's screen. A top session for an epic is asked for by name too, even when no issue may
start: it is not an issue and breaks no limit. With nothing of either to start, ask nothing about
starting.

A yes covers the issues it names, once. The next round is asked again.

### Phase 3 — Clean up, then start

**In this order, never in one batch.** The app can give a new session the folder a finished one
left, and a clean-up that runs after the start then deletes it under the running session.

1. **Finished sessions.** Offer to archive a session, which removes its worktree, only when all of
   this holds:
   - its PR is merged, and it is neither `working` nor `needs_input`;
   - its last report says the aftermath of `/next-issue` is done. The issue closes at the merge,
     but the handoff in `.remember/` is still moved out of the worktree after it;
   - `git -C <worktree> status --short` is empty;
   - no commit is left behind: `git -C <worktree> rev-parse HEAD` is what
     `gh pr view <pr> --json headRefOid --jq .headRefOid` says, or an ancestor of `origin/dev`.
     Being ahead of `dev` proves nothing, since a squash leaves every branch ahead.

   Say that the files Git ignores there (a local database, `.env`, `.remember/`) go with it.
   Anything short of that is named and left alone.
2. **Look that the folder is gone** (`git worktree list`, `ls .claude/worktrees`).
3. **Bring `dev` up to date**: on `dev` with a clean tree, `git pull --ff-only`. Otherwise leave
   this checkout as it is and say so; the brief then tells the session to start from
   `origin/dev`.
4. **Look once more** at `list_sessions` and the open PRs: another top session may have started
   something while the gate waited. An issue that has a session by now is not started again, and
   one that no longer fits the limits goes back to the gate.
5. **Start one session per issue** with `start_session`: `initiation` "user_asked", `context`
   "fresh", `use_worktree` true, titled `#<number> <the issue's title in a few words>`. A stacked
   one takes the branch below it as `source_branch`. Pick the effort by the work and say it in a
   line: high for data, sign-in, concurrency, e-mails or a migration; medium for an ordinary
   screen on existing parts; a cheaper model for mechanical work a check proves.

   A top session for an epic starts the same way but with `use_worktree` false, since it changes no
   file, and `/run-issues <epic>` as its whole brief. It takes no place among the sessions at once;
   the issues it starts do.

**Starting a stacked one, tell the session of the branch below** (`SendMessage`) which branch now
stands on it, since it cannot see one without a PR. From then on it does not rebase, and before its
merge it retargets the PRs above to `dev`, as
[docs/\_branching-model.md](../../../docs/_branching-model.md) § Stacked PRs says. The rebase it
leaves to their sessions: a branch checked out in another worktree cannot be rebased from its own.

**The brief** says what the issue does not, and nothing the skills already say:

- the issue, its epic, and the skills to run: `/plan-issue <n>`, `/implement-issue <n>`,
  `/ship-issue <n>`, then `/next-issue` for the aftermath, without picking the next issue: that
  is this session's;
- that the plan and the merge are the user's yes, asked in that session;
- what runs beside it: the other issues, their branches and the files to keep out of. When it
  cannot keep out of them, it stops and says so instead of editing them;
- for a stacked one: the branch it stands on, that the user agreed to it, that its feature branch
  is created from that branch and not from `dev`, and that the review and the PR take it as their
  base until it lands;
- what has to land before it. Until that has, its merge question recommends holding, and a stacked
  PR is never merged into the branch below it;
- the port for its fake when another session runs the same app's;
- what its last report holds: the PR, merged or what it waits on, what was not verified, and that
  the aftermath of `/next-issue` is done, its `.remember/` handoff moved to the main checkout.

### Phase 4 — When a session reports

A report is that session's word. Read the PR's state in one call
(`gh pr view <n> --json state,mergedAt,mergeable,isDraft,statusCheckRollup`) and believe the
rest: no second typecheck, test run or reading of the diff. Look further only at what the report
says was not verified, or what contradicts something you know.

- **Waiting for the user** → name the session with its link and what it asks. Do not answer for
  the user, and do not do its work here.
- **A green PR waiting for its merge, with a branch standing on it** → remind its session of what
  it was told when that branch started (Phase 3).
- **Merged** → check that the issue closed and, when it has an epic, is ticked there. Then tell every
  session building **or in review** whose files the merge touched to take the new `dev` in, once its own
  work is committed and never through `git stash`, which every worktree shares:
  - nothing stands on its branch, nor it on another → `git rebase origin/dev`, the force-push
    asked for there. One standing on a branch still unmerged waits until that lands;
  - **another branch stands on it → `git merge origin/dev`**, which keeps its commits, and the
    squash hides the merge. A rebase would rewrite them under the branch above, which keeps the
    old ones;
  - its branch stood on the merged one → `git rebase --onto origin/dev <its base>`, the base read
    from its own list as in Phase 2, never the merged PR's head, which is another commit once the
    parent was rewritten. The parent's subjects are in
    `gh pr view <merged-pr> --json commits --jq '.commits[].messageHeadline'`.
    `git log --oneline <its base>..<branch>` has to show its own commits only; when it does not,
    cherry-pick those, without the merges, onto `origin/dev` instead. A branch standing on this one
    in turn moves right after it, `git rebase --onto <this-branch> <its own base>`, read the same
    way.

  Then go back to Phase 1.
- **A finding it could not carry** → the issues under way come first, and you are the one who sees
  them all: hand it to the session of the one that can take it
  ([docs/\_workflow-skills.md](../../../docs/_workflow-skills.md) § Filing an issue, question 1).
- **Stopped or failed** → say why in a sentence and what it needs. A second session for the same
  issue starts only when the first one is closed.

**One PR lands at a time**, in the order the gate named, each on the user's yes in its own
session. Two merged together leave the second one's checks speaking about a `dev` that is gone.
The green PRs of other top sessions are in that order too.
When the order changes, tell the sessions it changes for.

**When the epic's last issue closes**, go through its _Done when_, tick what the merges
verified, name what they did not, and offer to close it. The decision is the user's.

**A project has no last issue.** Its session stays open with nothing left to start, and takes in
what the project has gained the next time it goes through Phase 1.

**Every round ends the same way**, one that starts nothing too: a short numbered list of what is
open, most important first. The step that unblocks the most, what else waits for the user, what
is running, and what starts next and after what.
