# 0111. The Remix apps' hand-written design-system classes are listed, and the list may only shrink

- Date: 2026-12-04
- Issues: #1239, #1251
- Later: 0119

## Context

The review of 4 Dec 2026 (`docs/review-2026-12-04-shared-components.md`) found Publikace and
Účty drawing the design system mostly by writing its `vdm-*` classes onto raw elements, with
copies that already disagree. The check below counts 311 such sites in 36 of Publikace's files
and 78 in 8 of Účty's. A rule alone had not held:
`PendingActions` was written after `PendingSubmit`. By the time #1239 was planned, #1253 had
already written the rule into Component API.

## Outcome

- **The rule stays in Component API**
  (`apps/publikace/.agents/rules/component-api/RULE.md`, § A design-system component is drawn
  through the package's component). It now also says:
  - a page never writes the classes first, not even once;
  - a part is never restyled from an app;
  - `vdm-sr-only` is the one class an app writes itself, since the design system names no other
    utility.
- **Each app's `app/design-system-classes.test.ts` holds today's sites**, by file and by class.
  `packages/ui/hand-written-classes.ts` counts them, block or element per file; it leaves out
  modifiers, comments and tests. A site the list does not hold fails the suite, and so does a
  listed one the code no longer has.

## What follows

- Each issue of epic #1251 takes its sites off the list in the same PR.
- A change that seems to need a new entry needs a component in `packages/ui` instead.
- Comments are dropped by the line, since TypeScript 7 offers no parser to the tests. If that
  heuristic misreads a file, the fix is in the scanner, not an entry.
- Once both lists are empty, #1254 moves the check into an oxlint rule, which sees a tree and
  flags a class in the editor. oxlint has no file of bulk suppressions, so before that a rule
  would need a disable comment on every listed site.

## Turned down

- **A rule file of its own** (`design-system-components/RULE.md`), as the issue proposed before
  #1253. It would say what Component API already says.
- **Sites by line number**, which break on every edit above them.
- **Counting modifiers**, which would make a change of variant touch the list.
- **A script that regenerates the list**, which would make growing it one command.
