# 0098. The plan and implement skills move the board's Status forward

- Date: 2026-11-29

## Context

[0091](0091-priority-and-effort-are-the-organisations-issue-fields-for-every-app.md) left the
board's Status to the project's own workflows, and no skill wrote a project field. The issue
carries a status of its own, which `/plan-issue` sets to _Todo_ and `/implement-issue` to _In
progress_. The board's Status is a separate field. The workflows of the Publikace board
(project 7) move it only when an item is added (_Todo_), when a pull request links and when the
issue closes. So while #1151 was being implemented, the issue said _In progress_ and the board
still said _Todo_, until its pull request opened.

Projects cannot show the issue's own status. A view groups by the board's Status (Todo, In
Progress, Done), Milestone, Type, Effort, Priority and the like, and the only issue fields a
board can add are Start date and Target date (read on 29 Nov 2026).

## Outcome

`/plan-issue` and `/implement-issue` move the board's Status with the issue's, to _Todo_ and _In
Progress_, through `node scripts/board-status.ts <n> <status>`. The script finds every board the
issue is on and moves the item forward only. It leaves an item that already stands at that
column or further along, and a board without a column of that name. The project's workflows still
move the Status when a pull request links and when the issue closes. No skill writes any other
project field. [docs/\_workflow-skills.md](../_workflow-skills.md) § The issue's type and status
and § Priority and effort describe it.

## What follows

- The script reads the field named `Status` and its options in their order. A board whose
  columns are renamed or reordered needs the skills' arguments to follow.
- The `gh` token needs the `project` scope; without it the script fails and the skill reports it.
- If Projects comes to offer the issue's own status as a field, a board grouped by it would
  need no script, and this entry should be revisited.

## Turned down

- **A board grouped by the issue's own status.** Projects does not offer it as a field.
- **Retiring the board's Status**, with status tracked only on the issue list's _Active_ tab. The
  board is where the newsroom's work is looked at, and its Done column comes from the workflows
  anyway.
- **A recipe in the skills' prose.** Setting one item takes four node ids from one query; a
  script with a tested choice of the column is less to get wrong each time.
