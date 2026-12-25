---
name: review-implementation
description: Review the implementation on this branch before a PR exists — read the local diff against the repo rules and check it against the GitHub issue's acceptance criteria. Report-only; edits only after approval. Use when a feature branch needs a review pass on its own, outside /ship-issue.
argument-hint: [issue-number]
allowed-tools: Bash(gh issue view:*), Bash(gh issue list:*), Bash(git rev-parse:*), Bash(git branch:*), Bash(git diff:*)
---

## Requested issue number

`$ARGUMENTS`

## Current branch

!`git rev-parse --abbrev-ref HEAD`

## Diff vs dev

!`git diff --stat dev...HEAD`

## Issue (only if a number was given above)

!`gh issue view $ARGUMENTS 2>/dev/null || echo "(no issue-number argument — derive it from the branch name above)"`

## Issue comments

!`gh issue view $ARGUMENTS --comments 2>/dev/null || true`

## Open issues (fallback list)

!`gh issue list --limit 20 --json number,title,labels --template '{{range .}}{{.number}}  [{{range .labels}}{{.name}} {{end}}]  {{.title}}{{"\n"}}{{end}}'`

## Task

Review the implementation on this branch against the issue above. This is a **pre-PR** stage:
the review runs on the local diff. `/ship-issue` runs the same review as its Phase A.

1. **Resolve the issue**: the argument, else the branch name (`feat/247-…` → `247`) and
   `gh issue view <number> --comments`, else ask. Do not guess.

2. **Find the app** the branch belongs to — `apps/web/**`, `apps/publikace/**`, or the
   repository's own files — and read that app's `AGENTS.md` § For the workflow skills.

3. **Extract the design** where the issue touches a designed screen: save the document with
   `Artifact` `read` and its `path`, then cut the screen out by its ID with the app's screen
   cutter (§ For the workflow skills, **Design project**) — here, never in a subagent — and save
   its text and notes to a scratchpad file. The screen decides, not the issue's summary of it.
   In a session without `Artifact`,
   [ux-designer.md](../../../.claude/agents/ux-designer.md) § Your tools names the call to use instead.

4. **Hand the review to the `implementation-reviewer` agent** (`.claude/agents/`). It reads
   every hunk in a fresh context — the session that wrote the code does not grade its own
   work — against the rules, `AGENTS.md`, the work log and the issue's acceptance
   criteria. Give it the issue number, the base (`dev`, or the parent branch when stacked),
   the app, the design file, if any, the plan's **The twin** section with any
   difference decided since, if there is one, and
   whether the plan puts the change behind the app's **Release gate**. On a large diff, spawn one per
   area in parallel and say which paths each one owns.

   **Pass the model and the effort per spawn** and say which in one line. With one agent per
   area, each area gets its own. The model is what the diff is:

   - **`opus`**, the agent's default — a diff with code, a migration, a test or a rule;
   - **`sonnet`** — a diff that changes only prose (docs, a work-log entry, a skill's or a
     guide's text) and no code.

   The effort is what a missed finding would cost:

   - **`medium`** — prose only, or a small code change that touches no data, sign-in or API;
   - **`high`** — any other code change;
   - **`xhigh`** — a change to what the app's `docs/security.md` guards (the sign-in and the
     session, an API another app or a job calls), a migration, or what an e-mail sends: a
     mistake there is hard to take back.

   There is no PR yet, so not the `code-review:code-review` plugin skill — it reads an
   existing PR and posts a comment with an AI-attribution footer. The built-in
   `/code-review` reviews the working diff but is **user-triggered**; suggest it if the user
   wants that engine first.

5. **One ranked report**, most-severe first: the agent's report, merged across agents when
   there were several. Check a finding against the code before you pass it on; drop what does
   not hold and say so.

6. **Stop and wait for approval.** No edits in this turn. After the user picks, apply the fixes
   and re-run the app's **Gates** (its `AGENTS.md` § For the workflow skills).
