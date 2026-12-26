# 0215. The agent rules stay in `.agents/rules/`, and Claude Code gets links to them

- Date: 2026-12-26

## Context

An agent had to find the rule for what it was about to change in the lists of the guides and open
it by itself. Claude Code loads a rule on its own, once it reads or edits a file the rule names,
when the rule is in `.claude/rules/` and lists its files under `paths:`.

## Outcome

The rules stay where they are, in the root's and the applications' `.agents/rules/`, as the skills
do, and `.claude/rules/` holds only symlinks to them. One command, `pnpm claude:link`, links both
the skills and the rules. A rule names its files under `paths:`; one about a situation rather than
a file has none and is not linked.

All links are in the root's `.claude/rules/`, an application's in a folder of its own, because
`paths:` are read from the folder that holds `.claude/`, and Publikace's rules bind the other Remix
apps and the shared packages too. They are gitignored, as
the root's skills are, and the root's `postinstall` writes them, so that a worktree has its own once
it is installed.

## What follows

- `scripts/link-claude.test.ts` fails when a Remix app is missing from the `paths:` of Publikace's
  rules, and tries the script on a fixture.
- A session started inside an application's folder loaded that application's rules but not the
  repository's shared ones when it was tried. The lists in the guides stay for that, and for tools that do not read `.claude/`.
- The current state is in the root [AGENTS.md](../../AGENTS.md) § Claude Code Skills and Rules.

## Turned down

- **Tracking the links in Git**: every new rule would need its link committed beside it, and the
  root's skills are not tracked that way either.
- **Moving the rules into `.claude/rules/`**: they are for every agent, not for one tool's folder.
- **Linking the rules by `pnpm claude:skills:link`**: a command named after skills must not do
  something else too. It became `pnpm claude:link`; two commands would leave one to be forgotten.
