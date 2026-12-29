# Workflow skills

The skills in `.agents/skills/` carry an idea from the moment somebody says it out loud to
the moment its PR is merged and the context window is thrown away, for every application in the
repository. This file is how to use them. Each one's own `SKILL.md` is the authority on what it
does; this is the map above them. Where a skill needs something that differs between the
applications — the gates, the documents, the design canvas, the commit scopes, the rules — it
reads it from the `AGENTS.md` of the application the issue belongs to, § For the workflow skills.

## Two families

They divide by what each one takes in hand.

**Before an issue exists**, the subject is an idea and the argument is a sentence:

| Skill            | Takes                                 | Ends with                                                                                                  |
| ---------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `/discover-idea` | an area — a screen, a flow, a surface | three to five evidenced candidates, and a recommendation of which to weigh first                           |
| `/review-idea`   | one proposal, in words                | a verdict: write the issue, ask design first, change the plan, or drop it — plus the argued text, unopened |

**Once there is an issue**, each one takes its number:

| Skill              | Takes             | Ends with                                                                      |
| ------------------ | ----------------- | ------------------------------------------------------------------------------ |
| `/plan-issue`      | issue number      | an approved plan in `~/.claude/plans/`, not a line of code                     |
| `/implement-issue` | issue number      | commits on a feature branch, typecheck and suite green, stopping before the PR |
| `/ship-issue`      | issue number      | a merged PR — after a question you answer                                      |
| `/next-issue`      | next issue number | a handoff, and a clean context window                                          |

One stands above that line, when a project, an epic or several issues are worked on at once:

| Skill         | Takes                                                 | Ends with                                                                              |
| ------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `/run-issues` | a project's title, an epic's number or several issues | a session started for each issue you agreed to, or the reason nothing should start yet |

Two stand outside both, called whenever something in the path is missing:

| Skill         | Takes                                   | Ends with                                                                       |
| ------------- | --------------------------------------- | ------------------------------------------------------------------------------- |
| `/ask-design` | the subject, or `check [code]` / `tidy` | a question uploaded to the design project, or an answer read back into the code |
| `/ask-copy`   | the subject, or `check` / `tidy`        | Czech UI text checked against the data model, questioned and answered in files  |

## Invoking them

Type `/name` and the argument — `/plan-issue 201`, `/discover-idea nahrání obrazových děl`. The
`argument-hint` in each skill's frontmatter is what autocomplete shows after the name.

Or say what you want and let the skill be found: every one of them carries a `description`
written to be matched, so _"naplánuj #201"_ reaches `/plan-issue` without the name being typed.
That is the reason these are skills rather than commands, and it is worth leaning on — the set is
large enough that remembering nine names is worse than describing the act.

## The issue's type and status

Every issue carries a type from the organisation: _Bug_ when the app does something other than
it should, _Feature_ when it does not yet do what the design draws, _Task_ for a deployment, a
job to set up or anything else that is work rather than behaviour.

Every issue also carries the **label of its application**, named after its folder in `apps/`
(`web`, `portal`, …), or `repo` when the work is the host's or the repository's own (CI, Docker,
the agent setup). Work on several applications carries the label of each. Type and label go on in the same command,
`gh issue create --type Feature --label <app>`, and an issue opened without them gets them at
once with `gh issue edit <n> --type … --add-label …`. A skill that lists or picks issues keeps
the ones of the app it works in: `gh issue list --label <app>`.

Every issue carries the organisation's two issue fields as well, **Priority** and **Effort**
(§ Priority and effort).

Its status on GitHub follows the line of skills, and the _Active_ tab of the issue list shows
what is _Todo_, _In progress_ or _In review_:

| Status        | Set by                                                                             |
| ------------- | ---------------------------------------------------------------------------------- |
| _Backlog_     | GitHub, when the issue is opened                                                   |
| _Todo_        | `/plan-issue`, once the plan is approved                                           |
| _In progress_ | `/implement-issue`, once it is on the branch                                       |
| _In review_   | GitHub, when a PR with `Closes #<n>` opens; `/ship-issue` sets it for a stacked PR |
| _Done_        | GitHub, when the issue closes; `/next-issue` checks it                             |

A skill never moves an issue back: a plan redrawn for an issue in progress leaves it there. The
status is read and set through the REST API, `gh api repos/{owner}/{repo}/issues/<n>` and the
same path with `-X PATCH -f status=…`, because `gh issue` does not know it yet.

An application's board has a Status of its own, which Projects cannot replace with the issue's
(§ Priority and effort). `/plan-issue` and `/implement-issue` move it with the issue's, to
_Todo_ and _In Progress_, through `pnpm -s -w board:status <n> <status>`, which never
moves an item back either.

**An epic is in progress from its first part on**, and stays so between two parts, until it is
closed. `board:status` with _In Progress_ takes every open issue above along, the split parent and
the epic over it: its board, its status and, where nobody is assigned, the user, who then leads it.
An epic nobody has started has no assignee. A planned part, _Todo_, moves nothing above it.

`/implement-issue` also assigns the issue to the user when it moves it to _In progress_
(`gh issue edit <n> --add-assignee @me`), and `/ship-issue` assigns the PR the same way.

## Filing an issue

Whichever skill or session files an issue, it answers three questions first, in this order. The
agent answers them and files; it does not hand the user a list of follow-ups to tick, because it
holds the context and the user does not. It reports what it filed, what it added to a running or
open issue and what it left out, one line each.

**1. Can work already running or open carry it?** Looked at in this order:

- **The issue being worked on and its unmerged PR**, this session's first, then another's. A finding
  with the same cause, or in the files the PR touches, is fixed there, and the issue's text and
  criteria are widened to match. The exception is one that would make the PR more than a reviewer
  reads in one sitting. When another session runs that issue, the finding goes to it as a comment on
  the issue and a message to the session.
- **An open issue.** Read them by their bodies, not only their
  titles (`gh issue list --label <app> --limit 100`, then `gh issue view` on the ones near it). Work the same PR
  would touch anyway — the same screen, the same flow, the same files, the same blocker — goes into
  that issue as a comment saying what it adds and why it belongs there. When it widens what the
  issue is about, the title is rewritten to cover both, and its Priority and Effort are weighed
  again (§ Priority and effort).
- **A new issue is for what neither can carry.** Its line in the report names the running and the open
  issues that were considered and says why none carries it.

**2. Is it the size of one PR?** An issue is one change a reviewer reads in one sitting and the
application can ship on its own: one behaviour on its surfaces, one job, one fix with its cause.

- **Too big** when it ships in parts that each work alone, or joins surfaces that do not need
  each other — a screen and a script in another repository, two unrelated flows. Split it; when
  the parts serve one aim, they are sub-issues of one issue (§ Splitting an issue).
- **Too small** when it needs no plan of its own: a string, a token, a few lines. It goes into
  the open issue nearest to it, or is made when a change next touches that file. Nothing is filed
  to sweep such things across the app.
- **A bug that no running or open issue carries is filed however small it is.** The size rule folds work into
  other issues; it never drops it.

The answer is the issue's **Effort** (§ Priority and effort): work bigger than _High_ is split.

**3. How much does it matter?** Each application weighs this its own way, and its `AGENTS.md`
§ For the workflow skills, **Issue weighing**, says how. The answer is the issue's **Priority**
(§ Priority and effort). The skill filing it sets Priority and Effort itself and says why in a
sentence.

## Splitting an issue

**Work that ships in more than one PR gets a sub-issue for each.** The board then shows every
finished part as _Done_, and a PR closes exactly what it did. One issue with "PR A" and "PR B" in
its text stays _In progress_ while half of it is already on `dev`. `/review-idea` splits work it can
see is too big; `/plan-issue` splits an issue whose plan turns out to need more than one PR.

**Where to cut.** Each part merges on its own and leaves `dev` working, and a reviewer reads it in
one sitting. A part somebody can use or see is better than a layer of code; a part that only
prepares the ground is worth its own issue when two later parts need it. Two or three parts are
usual; with more, look again whether it is one aim.

**Not split:**

- one PR with several commits, however many steps its plan has;
- a pure refactoring in stacked PRs ([\_branching-model.md](_branching-model.md) § Stacked PRs),
  which changes nothing anybody sees;
- a part that could not be merged without the next one: the cut is in the wrong place.

**The parent** keeps what is true of the whole: the problem, the design and the plan, one file for
all its parts. It is not built itself. It takes Effort _High_, moves to _In progress_ with its first
part, and is closed after the last one. An issue of an epic is split the same way and stays in the
epic, its parts listed under it in the epic's text.

**Each sub-issue** stands on its own, because a session builds it without reading the others:

- a title that names its own problem, never "part 1 of …";
- its own acceptance criteria. Every criterion of the parent is in exactly one part, or is named in
  each part that meets a piece of it;
- _Not in scope_ names what the other parts carry, and _Waits on_ the part that has to be merged
  first, by its number;
- its own type and Effort, and the parent's label, milestone, Priority and board.

The parts are filed in the order they are built, each in one go:

```sh
# with --milestone "<title>" when the parent has one
url=$(gh issue create --type Feature --label <app> --title "…" --body-file <file>)
n=${url##*/}
gh api -X POST repos/{owner}/{repo}/issues/<parent>/sub_issues \
  -F sub_issue_id="$(gh api repos/{owner}/{repo}/issues/$n --jq .id)" --jq .number
gh project item-add <board> --owner vednemesicnik --url "$url"
```

Priority and Effort follow as § Priority and effort shows. `sub_issue_id` is the issue's `id`, not
its number.

## Priority and effort

Every issue of every application carries two fields the organisation defines on its issues,
**Priority** and **Effort**. They are the one place either is kept: no project, label or title
holds a priority. Only members of the organisation see them.

**Priority** says how soon the work is needed. Each application's **Issue weighing** names what
the values are weighed against (its next release, or a goal its guide names) and what they mean
there; the shape is shared:

| Priority | Means                                                                                                       |
| -------- | ----------------------------------------------------------------------------------------------------------- |
| _Urgent_ | production is broken: a hotfix into `main` ([\_branching-model.md](_branching-model.md) § Hotfix procedure) |
| _High_   | what the application's **Issue weighing** weighs against needs it now                                       |
| _Medium_ | needed for that, not blocking                                                                               |
| _Low_    | can wait                                                                                                    |

**Effort** says how big the work is, the size rule of § Filing an issue in one word:

| Effort   | Means                                                              |
| -------- | ------------------------------------------------------------------ |
| _Low_    | fits one session: planned, built and shipped in one context window |
| _Medium_ | one issue from plan to merge, along the whole line of skills       |
| _High_   | a large PR, at the edge of what a reviewer reads in one sitting    |

Work bigger than _High_ is split into sub-issues (§ Splitting an issue), under an epic when it is
bigger than one plan. An epic takes the Priority of its most pressing open sub-issue and Effort
_High_; its sub-issues carry their own sizes.

- **Setting them.** Whoever files an issue sets both (§ Filing an issue). `/plan-issue` corrects
  Effort once the plan shows the size; a plan bigger than _High_ is a reason to split the issue,
  not to stretch the value. Whoever widens or narrows what an issue is about weighs both again.
- **Order.** Priority decides (_Urgent_, _High_, _Medium_, _Low_, then an issue without one);
  among the same priority the older issue goes first; a real blocker still holds, so an issue
  that waits on another one, on a hand step or on a decision of the user's waits whatever its
  priority. Effort does not reorder; it stands beside each candidate, so a short window can take
  a small one.

The REST API reads and writes the fields by the field's id and the option's name. Look the
field's id up by its name each time; it is never written into a skill:

```sh
# Set Priority and Effort on an issue; a field not named keeps its value
fields=$(gh api orgs/vednemesicnik/issue-fields)
jq -n --argjson fields "$fields" '{issue_field_values: [
  {field_id: ($fields[] | select(.name == "Priority") | .id), value: "Medium"},
  {field_id: ($fields[] | select(.name == "Effort") | .id), value: "Low"}]}' |
  gh api -X POST repos/{owner}/{repo}/issues/<n>/issue-field-values --input -

# Read an issue's fields
gh api repos/{owner}/{repo}/issues/<n>/issue-field-values \
  --jq '.[] | "\(.issue_field_name): \(.single_select_option.name)"'

# Clear one field
gh api -X DELETE repos/{owner}/{repo}/issues/<n>/issue-field-values/<field-id>

# An application's open issues in order, Effort beside each
gh api 'repos/{owner}/{repo}/issues?labels=<app>&state=open&per_page=100' --jq '
  def field($name): [.issue_field_values[]? | select(.issue_field_name == $name)
    | .single_select_option.name][0] // "—";
  [.[] | select(.pull_request | not)
    | {number, title, created_at, priority: field("Priority"), effort: field("Effort")}]
  | sort_by({"Urgent": 0, "High": 1, "Medium": 2, "Low": 3}[.priority] // 4, .created_at)
  | .[] | "#\(.number)  \(.priority)  \(.effort)  \(.title)"'
```

The last one reads one page of a hundred; past a hundred open issues, read every page with
`gh api --paginate --slurp … | jq 'add | …'` so the sort sees them all. The GraphQL API has the same in `setIssueFieldValue` and
`deleteIssueFieldValue`, with the node ids of `organization.issueFields`.

**A project is a board, not a priority.** An application may keep a board of its issues in an
organisation GitHub Project, which its **Issue weighing** names (Publikace: 7). The skill filing
an issue adds it there (`gh project item-add <n> --owner vednemesicnik --url <issue-url>`). Its
Status moves forward from two sides: `/plan-issue` and `/implement-issue` set _Todo_ and _In
Progress_ with `pnpm -s -w board:status <n> <status>` (log 0098), and the project's own
workflows move it as PRs link and issues close. No skill sets any other field there, and the
script needs a `gh` token with the `project` scope. Project 7's own `Priority` field (P1, P2,
P3) is retired: its values moved to the issue field on 27 Nov 2026 (log 0091), and nothing reads
it. A new project belongs in its application's `AGENTS.md`, never in a skill.

## Planning a version

An application tagged by semver (its style in `RELEASE_STYLES`, `scripts/release-version.ts`)
plans only its **majors**, each as a GitHub milestone titled after the tag, `<app>-vX.0.0`
([\_branching-model.md](_branching-model.md) § Versions). A patch or a minor is not planned:
the release names it by what it carries, and it has no milestone. Priority puts nothing into a
milestone; the application's **Issue weighing** says what Priority is weighed against. An
application tagged by date (the web) has no milestones.

- **Opening it.** The first issue whose work needs a major creates its milestone
  (`gh api -X POST repos/{owner}/{repo}/milestones -f title="<app>-v2.0.0"`) and joins it.
- **Filling it.** An issue joins the milestone when its work is part of that major: work behind
  the gate and the PR that turns it on ([\_branching-model.md](_branching-model.md)
  § Unreleased work behind a gate). The contract step of its migration stays out, since it
  ships in a later release than the major (§ Migrations: expand, then contract there). An issue
  joins whatever its Priority, with `--milestone "<title>"` on `gh issue create` or
  `gh issue edit <n> --milestone "<title>"`, and leaves with `--remove-milestone` when its work
  stops being part of the major. Both take the title, so a milestone's number is never written
  into a skill.
- **Reading it.** `/next-issue` says how many of an open major's issues are open and closed.
- **Closing it.** `/release-pr` names a major only once its milestone has no open issue, and
  closes the milestone after the merge.

## Where each one stops, and why

The gates are the point of the sequence. A skill that ran past its gate would be deciding
something that is not its to decide.

- `/discover-idea` **weighs nothing.** The pass that invents an idea is the worst judge of it, so
  it hands the candidates over rather than acting on the best one.
- `/review-idea` **opens no issue.** It produces the argued text; you open it. Its most valuable
  outcome is a well-argued no, and a skill that could open issues would find fewer of them. The
  one thing it writes is the documents of the written design, under _Change the plan_, and it
  commits none of them.
- `/plan-issue` **writes no code**, and `/implement-issue` **opens no PR**.
- `/run-issues` **starts nothing you did not name, and no issue while a limit is broken**
  (§ Several issues at once). It reads no code and approves no plan or merge: those stay in the
  session of each issue.
- `/ship-issue` **asks before merging, then merges.** Green is not the same as wanted — a PR can be green and deliberately
  unmerged — so the merge is the answer to a question, not the end of a
  ramp. Answer it yes and the same run lands the PR.
- `/ship-issue` **retargets children before it lands anything.** The flag that is right for a
  feature branch closes an open PR when something is stacked on it, and a closed PR whose base is
  gone cannot be reopened. That check reads the live list of open PRs at the moment of the merge,
  which is why it lives in the run rather than in a command written out earlier. See
  [\_branching-model.md](_branching-model.md).

All four of the numbered stages **end on the same shape**: the report closes with what is still
open, as a short numbered list in the order it should be done, the stage's own next command being
one item on it rather than the whole of it. The gate above says what a skill may not decide; this
says what it may not leave unsaid. A stage that names only `/implement-issue` or `/next-issue`
hides whatever fell outside the pipeline — a design question waiting on an answer, a drawing the
change left stale, a follow-up worth its own PR — and those are precisely what a context window
ends without. Each of the four carries the rule tuned to what that stage actually leaves behind,
so the four are not copies of one another.

To land a PR an earlier session opened, run `/ship-issue` on its branch: it finds the existing PR
instead of opening one and carries on from the checks.

`gh pr merge` falls under the `Bash(gh pr *)` allow rule, so it does not raise a permission
prompt. The question inside `/ship-issue` is the only stop between a green PR and a landed one.

## Several issues at once

One session takes one issue from plan to merge. Issues that do not wait on each other can run side
by side: a top session starts a session for each, in its own worktree. It is worth it only while
the sessions stay out of each other's files and the top one adds no work of its own.
`/run-issues` is that top session: it reads the limits from this section and holds to them.

A top session stands over a GitHub project (`/run-issues Publikace`), an epic or a list of issues,
and several can be open at once:

- **A project's session** is titled `Projekt <title>`, takes the project's open issues outside
  epics and stays open, since a project has no last issue.
- **An epic has a top session of its own.** The project's session only reports the epic and links
  that session, or proposes one when there is none.
- **An issue in two projects** is led by the top session that started it. The other one reports it.
- **The limits count across all top sessions together**, not for each of them.

What every top session holds to:

- **The top session only directs.** It picks the issues, compares the files they will touch,
  starts the sessions and keeps the order of the merges. It reads no code, plans nothing and
  repeats no check a session has passed: of a finished one it reads the PR's state and the
  report. Reading everything twice is what makes a session above the others cost more than it
  saves.
- **A session carries its whole issue**: `/plan-issue`, `/implement-issue`, `/ship-issue` and the
  aftermath of `/next-issue`, while what comes next is the top session's to propose. Its brief
  names the issue and those skills, not their steps, and planning and building are not split
  between two sessions. The plan and the merge are still approved by you, in that session.
- **Three issues at a time at most**, whichever top sessions started them. Each
  application's test suite takes every core, and the plans, the copy and the merges all wait for
  you.
- **Side by side across applications, one after another inside an epic.** The issues of an epic
  usually change the same routes, environment and documents, so the next one starts once the
  previous one is on `dev`. When it cannot wait, it is stacked
  ([\_branching-model.md](_branching-model.md) § Stacked PRs), and no more than two unmerged
  branches stand on each other: every fix in the lowest has to be carried through all those
  above it, and a stacked PR has no CI.
- **One session at a time changes what everybody shares**: `packages/`, the host, CI and the
  agent setup. The others wait for its merge, then rebase.

Two sessions in one application each run its fake on a port of their own (`PORT=…`), since the
default one is taken by whichever started first.

## The written design

Each application keeps a plan of what it does, what it stores and whom it lets in — its product,
architecture and security documents — and a design canvas for how each screen looks and reads;
its `AGENTS.md` § For the workflow skills names them. When the two disagree, the question decides
which one gives way: a question of UX is the canvas's, answered through `/ask-design`, and one of
product, architecture or security is the documents', decided by the agent running the skill,
because the design answers UX only. The agent holds the documents, the code and the evidence, so
it states those decisions with their reasons rather than asking; you are asked only where the call
turns on something only you know, and then with its recommendation first.

The documents change whenever what they say stops being true, and every skill reads them for that:

| When the plan changes…                                                               | the documents change in                                                                                        |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| with code — an issue adds a state, a rule, a job, a door                             | the issue's own PR: `/plan-issue` names the sections, `/implement-issue` edits them, `/ship-issue` checks them |
| without code — a decision, a service that changed, a rule the newsroom does not keep | a `docs/…` branch from `/review-idea`'s _Change the plan_, committed when you say so                           |
| unnoticed — a merge that left them behind                                            | a follow-up `/next-issue` offers                                                                               |

`/discover-idea` reports a document that has fallen behind as a candidate and edits nothing,
because whether the document or the code is the one that is wrong is a judgement. The documents
say what is true now, never what it used to be: git keeps the history. What the work settles that
the documents do not say goes into the repository's [work log](work-log/README.md) (`/log-work`).

## Where they live, and the links that get them there

The workflow skills are tracked in the root **`.agents/skills/`**, one copy for every
application, beside `log-work`, `release-pr`, `review-implementation` and
`modern-web-guidance`. Each application's own skills — the guidance for its stack and its house
style — are tracked in **`apps/<app>/.agents/skills/`**: the web's `react-router`, `prisma-*`,
`general-guidance` and `component-authoring`; Publikace's `remix`, which is not tracked but copied
from the installed `@remix-run/cli` template, since the published package is its only source.

Claude Code looks in **`.claude/skills/`**, whose links Git ignores, but for the web's.
`pnpm claude:link`, run from the root, joins the two: one symlink per skill,
`.claude/skills/<name> → ../../.agents/skills/<name>`, at the root and in each application. `pnpm
install` runs it at its end, outside CI; run it by hand after adding, renaming or removing one. For each
skill it writes a missing link, removes a link whose skill is gone, and leaves a **real
directory** of that name alone, naming it in the output — so an experiment of your own can sit
in `.claude/skills/` uncommitted. The same command links the rules (root
[AGENTS.md](../AGENTS.md) § Claude Code Skills and Rules).

A session started at the root sees the root's skills at once and an application's once it reads
or edits a file in that folder; a session started inside an application sees both. An
application's `CLAUDE.md` (two lines importing its `AGENTS.md`) loads the same way. Subagents are
read from the root's `.claude/agents/` only, so `ux-designer` and `implementation-reviewer` take
the application from their brief.

## Editing a skill

A skill is a directory with a `SKILL.md` in it. The frontmatter fields used here:

| Field           | What it does                                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------------- |
| `name`          | the `/name` it answers to; must match the directory                                                      |
| `description`   | what Claude reads to decide whether to offer the skill — the trigger, not decoration                     |
| `argument-hint` | the placeholder autocomplete shows after the name                                                        |
| `allowed-tools` | tools pre-approved for the turn that invokes the skill, so a read-only sweep does not prompt eight times |

Two more exist and are not used here. `disable-model-invocation: true` keeps a skill out of
Claude's reach entirely, including from other skills: a skill carrying it cannot be reached by the
Skill tool at all, only by you typing its name. `user-invocable: false` does the reverse.

Claude Code picks up edits during a session, without a restart, and follows the symlink to do it
— editing `.agents/skills/<name>/SKILL.md` is enough. A **new** skill is seen only once it has a
link, so `pnpm claude:link` is the step that publishes it. Creating the top-level
`.claude/skills/` when it did not exist at startup is the one case that needs a new session
before it is watched.

To check what a session actually sees, ask one that has just started:

```sh
claude -p "List ONLY the names of the skills from this repo's .claude/skills, comma separated." \
  --model claude-haiku-4-5-20251001
```

It lists a linked skill exactly as it lists a real one, which is what makes it a check on the
links as much as on the frontmatter.

## What does not live here

The rules — `.agents/rules/` at the root for the whole repository, `apps/<app>/.agents/rules/`
for one application — are the mandatory conventions. They are not skills: each `AGENTS.md`
names its rules and the moment each applies, and a rule is read by its path before acting
rather than invoked. A rule binds the folder it sits in.

Each application's copy context document is consulted by **somebody outside this repository** —
the copywriter in the shared room reads it whole at the start of every `/ask-copy` thread. It
lives in the application's `docs/` rather than beside the skill because it describes what the
application does, kept true by whoever changes it.
