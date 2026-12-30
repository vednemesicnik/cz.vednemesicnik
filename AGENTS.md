# AGENTS.md

Agent guidance for working with code in this repository: the monorepo of the student magazine
Vedneměsíčník's applications. This file holds what is true for the whole repository. Each
application has its own guide, read when the work is inside it:

- **The web** — [apps/web/AGENTS.md](apps/web/AGENTS.md): the public site and its
  administration, React Router v8, Prisma and SQLite.
- **Publikace** — [apps/publikace/AGENTS.md](apps/publikace/AGENTS.md): the newsroom's
  publication app, Remix 3 on `node:sqlite`.
- **Žádosti** — [apps/zadosti/AGENTS.md](apps/zadosti/AGENTS.md): where people ask the
  association for something, an account, a donation's confirmation, a place in the newsroom or membership, Remix 3 on `packages/ui`; first
  released as Účty, `ucty-v1.0.0` (#1174), renamed in #1585.
- **Schůzky** — [apps/schuzky/AGENTS.md](apps/schuzky/AGENTS.md): the association agrees on a
  meeting date, Remix 3 on `packages/ui`; first released as `schuzky-v1.0.0` (#1303).
- **Portál** — [apps/portal/AGENTS.md](apps/portal/AGENTS.md): the association's intranet, what
  waits for a person and their groups' links, Remix 3 on `packages/ui`; first released as
  `portal-v1.0.0` (#1497).
- **Úkoly** — [apps/ukoly/AGENTS.md](apps/ukoly/AGENTS.md): a board per Google group where people take
  the association's tasks on themselves, Remix 3 on `packages/ui`; first released as
  `ukoly-v1.0.0` (#1842).
- **Fakturace** — [apps/fakturace/AGENTS.md](apps/fakturace/AGENTS.md): the association's invoices,
  Remix 3; served behind its release gate until `fakturace-v1.0.0` (#1956).

## Repository Layout

A pnpm workspace (`pnpm-workspace.yaml`, `packages: ['apps/*', 'packages/*']`), one lockfile:

- **The root is the host**: `server.ts` + `server/`, the Node server that serves every
  application on the Fly machine by `Host`, with `instrument.server.ts` (Sentry), Docker, Fly,
  CI, the backup scripts, the agent setup and the repository docs in `docs/` (deploy, backups,
  branching, work log).
- **The web lives in `apps/web`** (package `web`): the React Router app, its Prisma schema and
  migrations, public files, configs and its own docs in `apps/web/docs/`.
- **Publikace lives in `apps/publikace`** (package `publikace`): a Remix 3 app with its own
  tools (oxlint, oxfmt, `remix test`, `remix doctor`). The host serves it on
  `publikace.vednemesicnik.cz` from its sources, with its variables prefixed `PUBLIKACE_`.
- **Žádosti lives in `apps/zadosti`** (package `zadosti`): a Remix 3 app on Publikace's stack and tools,
  first released as Účty (`ucty-v1.0.0`, #1174) and renamed in #1585. The host serves it on
  `zadosti.vednemesicnik.cz` from its sources, with its variables prefixed `ZADOSTI_`.
- **Schůzky lives in `apps/schuzky`** (package `schuzky`): a Remix 3 app on the same stack and
  tools, first released as `schuzky-v1.0.0` (#1303). The host serves it
  on `schuzky.vednemesicnik.cz` from its sources, with its variables prefixed `SCHUZKY_`.
- **Portál lives in `apps/portal`** (package `portal`): a Remix 3 app on the same stack and
  tools, first released as `portal-v1.0.0` (#1497). The host serves it
  on `portal.vednemesicnik.cz` from its sources, with its variables prefixed `PORTAL_` (#1507).
- **Úkoly lives in `apps/ukoly`** (package `ukoly`): a Remix 3 app on the same stack and tools,
  first released as `ukoly-v1.0.0` (#1842). The host serves it on
  `ukoly.vednemesicnik.cz` from its sources, with its variables prefixed `UKOLY_` (#1854).
- **Fakturace lives in `apps/fakturace`** (package `fakturace`): a Remix 3 app taken over from a
  private repository, without its history (log 0229). It stands on `packages/server-kit` and
  in the frame of `packages/ui`; the screens inside it move there with #1954. The host serves it on
  `fakturace.vednemesicnik.cz` from its sources, with its variables prefixed `FAKTURACE_`, and backs it
  up every night (log 0240).
- **What the Remix apps share lives in `packages/`.** `packages/ui` (`@vednemesicnik/ui`,
  private) holds the design system's copy (`ds/`) and the generic components that write its
  `vdm-*` markup, as sources each app loads and serves through a mount of its own asset server,
  and the apps' favicons, which the server kit answers at each app's root
  ([packages/ui/AGENTS.md](packages/ui/AGENTS.md); what there is already,
  [docs/components.md](packages/ui/docs/components.md)). It has its own tools (oxlint, oxfmt,
  `remix test`), is never deployed or tagged on its own, and its change counts as a change of
  every app that depends on it. `packages/server-kit` (`@vednemesicnik/server-kit`, private)
  holds the server code the Remix apps share, the same way: the asset server's factory, the
  database's opening and migrating, the environment rule, the release gate, the shape of
  error reporting, the mechanism of the Google sign-in and the session (`sign-in/`), the Google
  account an app works as with its token (`app-account/`) and the background jobs' runner, records, schedules and words (`jobs/`)
  ([packages/server-kit/AGENTS.md](packages/server-kit/AGENTS.md); what there is already,
  [docs/modules.md](packages/server-kit/docs/modules.md)). It is
  mounted by no asset server; an app keeps what is its own (routes, policy, defaults).
  A generic component goes into `packages/ui` from the start, as its guide says. **Code written
  for one app moves into a package when a second Remix app needs it**, in the change that needs
  it, rather than being copied (logs 0101, 0103, 0107).

Run commands from the root: its scripts forward to the web (`pnpm app:dev` runs
`pnpm --filter web app:dev`) and to Publikace (`pnpm publikace:test` runs
`pnpm --filter publikace test`), to Žádosti (`pnpm zadosti:test`), to Schůzky (`pnpm schuzky:test`), to Portál (`pnpm portal:test`), to Úkoly (`pnpm ukoly:test`), to Fakturace (`pnpm fakturace:test`) and to the shared packages
(`pnpm ui:test`, `pnpm server-kit:test`), and each application's
scripts run with its own folder as the working directory. In the image the repository sits
under `/srv` (`/srv/server.ts`, `/srv/apps/web`, `/srv/packages/ui`).

**Which app a change belongs to** is decided by its files: `apps/web/**` is the web's,
`apps/publikace/**` is Publikace's, `apps/zadosti/**` is Žádosti's, `apps/schuzky/**` is Schůzky's, `apps/portal/**` is Portál's, `apps/ukoly/**` is Úkoly's, `apps/fakturace/**` is Fakturace's, `packages/ui/**` and
`packages/server-kit/**` are the shared packages' and are checked by the apps that use them too, and anything else (the host, CI, Docker, the agent setup, the repository
docs) is the repository's own. An application's tools bind its folder only; its rules, § Agent Rules.

## Code Editing Workflow

Change existing files with the Edit tool, so every change reaches the user as a reviewable diff in the IDE; use Write only for new files.

## Development Commands

```bash
pnpm install                       # One install for the whole workspace (pnpm 12.18)
pnpm claude:link                   # Link the agent skills and rules (see Claude Code Skills and Rules)
pnpm lefthook:install              # Install the Git hooks (postinstall does it too)
pnpm biome:check                   # Lint and format check of the root and the web (Biome)
pnpm dedupe --check                # Fail on duplicate versions pnpm dedupe can collapse (CI)
pnpm app:start                     # Run the host over the web's production build
pnpm docker:compose:up             # Start the local Docker containers
pnpm docker:compose:down           # Stop them
pnpm db:backup                     # Back up the production database to the bucket
pnpm env:sync                      # Bring every .env up to date with its .env.example (--check)
```

Each application's own commands are in its guide.

Every dependency is named by its exact version, never a range: `saveExact` in `pnpm-workspace.yaml`
makes `pnpm add` write it so, and `server/exact-dependency-versions.test.ts` fails on a range.

Every action in a workflow is pinned to the full SHA of its commit, GitHub's own too, with the
whole version alone in the comment behind it (`# v7.0.1`), since Dependabot rewrites only a comment
that ends in the version; `server/pinned-actions.test.ts` fails on anything else.

When the dedupe check fails, often on a Dependabot PR, run `pnpm dedupe` and commit the
lockfile: two copies of a package such as ProseMirror break at runtime.

Biome formats the root and the web: format with `pnpm exec biome check --write <files>`.
Prettier is installed only as a transitive dependency; running it rewrites files into a style
the repository doesn't use. Publikace formats with its own oxfmt.

### CI

The `branch-protection` ruleset requires checks by job name, so every job is named for
what it checks. `.github/workflows/web.yml` checks the web: `web-lint`, `web-typecheck`,
`web-test`, `web-build`, `web-storybook`. `.github/workflows/publikace.yml` checks Publikace:
`publikace-lint`, `publikace-format`, `publikace-typecheck`, `publikace-test`,
`publikace-doctor`. `.github/workflows/zadosti.yml` checks Žádosti: `zadosti-lint`, `zadosti-format`,
`zadosti-typecheck`, `zadosti-test`, `zadosti-doctor`. `.github/workflows/schuzky.yml` checks Schůzky:
`schuzky-lint`, `schuzky-format`, `schuzky-typecheck`, `schuzky-test`, `schuzky-doctor`.
`.github/workflows/portal.yml` checks Portál: `portal-lint`, `portal-format`, `portal-typecheck`,
`portal-test`, `portal-doctor`. `.github/workflows/ukoly.yml` checks Úkoly: `ukoly-lint`,
`ukoly-format`, `ukoly-typecheck`, `ukoly-test`, `ukoly-doctor`. `.github/workflows/fakturace.yml`
checks Fakturace: `fakturace-lint`, `fakturace-format`, `fakturace-typecheck`, `fakturace-test`,
`fakturace-doctor`, `fakturace-e2e`. `.github/workflows/ui.yml` checks the UI package:
`ui-lint`, `ui-format`, `ui-typecheck`, `ui-test`; `.github/workflows/server-kit.yml` checks the
server kit: `server-kit-lint`, `server-kit-format`, `server-kit-typecheck`, `server-kit-test`.
Publikace's, Žádosti's, Schůzky's, Portál's, Úkoly's and Fakturace's jobs run on a change in either package too.
`.github/workflows/repo.yml` checks what belongs to no application: `repo-lint` (the lockfile,
Biome outside `apps/` and `packages/`), `host-typecheck`, `host-test` and `image` (the one
Docker image). On a pull request each of these jobs runs only when its files change: a
`dorny/paths-filter` job and a job-level `if:`, never `on.paths`, since a skipped job passes a
required check and a workflow that never starts leaves it "expected". `deploy.yml` calls every
workflow, with every job running. A new application gets its own workflow, with jobs named
`<app>-…`, and its names go into the ruleset. Two checks run on every PR, with no paths filter:
`pr-title` (`pr-title.yml`) and `release-version` (`release-version.yml`), the tag each changed
application would get from a PR into `main`; `release.yml` writes those tags after the merge
(§ Releases).

### Git Hooks

One `lefthook.yaml` for the repository; each application's commands check its own files with
its own tools. The root `postinstall` runs `lefthook install` (lefthook's own install script is
refused in `pnpm-workspace.yaml`); `pnpm lefthook:install` does it by hand.
On push, a Remix app's typecheck and suite run once when the app or a shared package changes, and
the suites run one after another, since each already takes every core.
On commit, `scripts/check-migrations.ts` refuses a change of a migration that is already on `dev` or
`main`.

### Claude Code Skills and Rules

The skills and rules live in `.agents/skills/` and `.agents/rules/` — the repository's at the
root, each application's own in `apps/<app>/.agents/`. Claude Code looks in `.claude/skills/` and
`.claude/rules/`, so one command links them there, one symlink each:

```bash
pnpm claude:link                   # Link the skills and the rules from .agents/ into .claude/
```

`pnpm install` runs it at its end (Publikace's `remix` skill is copied from the installed Remix
CLI). Run it from the root by hand after a pull that adds a skill or a rule, and after adding,
renaming or removing one; where `CI` is set the install leaves it out, so a Claude Code cloud
environment's setup script may have to run it. It is idempotent, removes links to what is gone, and never replaces a real file or directory, so
personal skills can sit next to the linked ones.

The links are gitignored, but for the web's skills. Worktrees under `.claude/worktrees/` pick up the main checkout's skills but
not its rules, since a rule's paths are read from the folder its `.claude/` is in: a worktree has
its rules once `pnpm install` has run there.

**An application's skills load on demand.** A session started at the root sees the root's
skills at once and an application's (`apps/web/.claude/skills/`, `apps/publikace/.claude/skills/`)
once it reads or edits a file in that folder; a session started inside an application sees both.
The application's `CLAUDE.md` loads the same way.

**A rule loads with the files it names.** Its frontmatter lists them under `paths:`, as globs from
the root, and Claude Code loads it once it reads or edits a matching file. `description` is for
everybody else: Claude Code reads `paths:` alone. A rule about a situation rather than a file
(`decide-and-inform`, `self-review-before-pr`) has no `paths:` and is not linked, since it would
load into every session; the lists in § Agent Rules name it. A new Remix app is added to the
`paths:` of Publikace's rules.

### Claude Code Hooks

The project's hooks are in `.claude/settings.json`, tracked so that worktrees have them. There is
one, `scripts/thread-guard.ts`: while somebody in the shared room (`ai-dev-exchange`) waits on a
thread this session opened or answers in, it refuses every call but the one that takes the
session's turn, and the end of the turn with it; no pull request is opened or merged while such a
thread is open. Subagents and sessions without a thread are not held. When it refuses, answer or
close the thread; when the room itself is out of reach, tell the user with `AskUserQuestion`. The
threads a session follows are in `tmp/thread-guard/`, one file per session. A session started
inside an application's folder may not load the hook, so the rule of `/ask-copy` holds there by
itself.

### Claude Code Subagents

Project subagents are committed in `.claude/agents/`,
so worktrees and cloud environments have them without a link step. A session started at the
root reads them from the root only, so there is one of each for every application. A subagent
cannot ask the user anything, so only self-contained work that changes nothing in the
repository goes to one; the interactive pipeline skills stay in the main session.
The model in an agent's frontmatter is its default; the skill that spawns it picks the model per
spawn by the work, and the effort where the skill says so.

- `implementation-reviewer` — the pre-PR review for `/review-implementation` and
  `/ship-issue`, in a fresh context, against the rules of the app the diff touches.
- `ux-designer` — answers a design question from a brief and draws it in the design artifacts,
  for `/ask-design`. The brief names the app's design canvas and design project document; the
  design system is shared.

### Branching & Pull Requests

`dev` is the default branch; `main` is production and the only deploy source. Branch
off `dev` in kebab-case with the issue number (e.g. `feat/155-branching-model-dev`) and
target `dev` in the PR. A small follow-up goes straight to a PR without an issue, on a
branch without a number (e.g. `ci/pr-title-check`). Releases (`dev → main`) and hotfixes
target `main`. Nobody pushes to `main` or `dev`: a PR needs one approval and green checks,
and an admin lands their own with `gh pr merge … --admin`, only once its checks are green.
See `docs/_branching-model.md` for the full flow and merge-method conventions.

### Issues

One repository holds the issues of every application, told apart by labels named after the
application's folder (`web`, `portal`, …); the host's and the repository's own work (CI, Docker,
the agent setup) carries `repo`. Every issue is opened with its
organisation type and its label in one command
(`gh issue create --type Bug|Feature|Task --label <app>`), and work on an app lists its
own (`gh issue list --label <app>`). A new application gets a label of its own.
Every issue also carries the organisation's issue fields **Priority** (Urgent, High, Medium,
Low) and **Effort** (Low, Medium, High), set by whoever files it: Priority decides the order, age
breaks a tie, and each application's **Issue weighing** in its `AGENTS.md` says what its
priorities mean.
A project such as [Publikace (7)](https://github.com/orgs/vednemesicnik/projects/7) is a board
and holds no priority.
[docs/\_workflow-skills.md](docs/_workflow-skills.md) § The issue's type and status and
§ Priority and effort have the rest.

### Releases

One Fly app, one image and one deploy for every application: a release is one `dev → main`
PR (`/release-pr`), and every push to `main` deploys all of them. The release title is dated
(`release: 2026-11-26 — …`). Each application still has versions of its own: after every
merge into `main`, `release.yml` tags the merge commit for each application whose folder
changed and publishes a GitHub Release with the commits that touched it. Each application
picks its style in `scripts/release-version.ts`: the web by date (`web-2026-11-27`), Publikace
by semver (`publikace-v1.1.0`), named under `## Versions` in the release PR's body; a hotfix
takes the next patch. The `release-version` check shows every tag before the merge.
A semver application plans only its majors, each as a milestone titled after its tag, which
the release naming it closes ([docs/\_workflow-skills.md](docs/_workflow-skills.md) § Planning
a version). A release takes everything on `dev`, so user-visible work not to be released yet
merges there behind its application's release gate, hidden in production by `NODE_ENV` and
404 on the server; the PR that removes the gate turns it on
([docs/\_branching-model.md](docs/_branching-model.md) § Unreleased work behind a gate,
§ Versions).

## Documentation

The repository's documents are in `docs/`; each application documents itself in its own
`docs/`.

- `docs/_branching-model.md` - Branching model, unreleased work behind a gate, merge methods, stacked PRs, versions (tags, Releases, the `release-version` gate), hotfix procedure
- `docs/_workflow-skills.md` - The map of the workflow skills: what each takes and ends with, issue type and status, filing an issue, splitting one into sub-issues, priority and effort, planning a version, where each stops, running several issues at once, where the skills live
- `docs/_deploy-to-fly.md` - Deployment instructions
- `docs/_manual-database-backup.md` - Database backup procedures
- `docs/_manual-database-restore.md` - Database restore procedures
- `docs/work-log/` - Numbered work log for the whole repository: what the work settled on, when
  and why, and what was turned down; context, not rules (index and format in `README.md`,
  template in `_template.md`)

## Environment

Node.js >= 26.0.0 required (see `engines.node` in `package.json`; `.nvmrc` pins the major to
`26`), pnpm 12.18 (`packageManager`). Each application reads its own `.env` in its folder (see
its `.env.example`). `pnpm env:sync` (`pnpm -w env:sync` inside an app's folder) rebuilds each
`.env` on its example after a pull: the example's comments and order, the file's own values, a new
variable with the example's value, and whatever else the file holds (a variable the example no
longer names, a commented-out value, a comment of its own) kept at the end, never dropped; only a
comment the example has or once had gives way. The file before the last change stays in
`.env.backup`, which `.gitignore` leaves out of Git with every `.env.*` but the example, and
`.dockerignore` out of the image with every `.env.*`. A `.env` it cannot rebuild safely is left
alone and named, and it writes nothing that Node's parser would read differently; dotenv (the
web's Prisma CLI) and Docker Compose are not compared. It prints the example's names and line
numbers, never values. An agent never runs it and never opens `.env.backup` either: both hold the
live secrets.

`.claude/settings.json` denies Claude Code every `.env` and `.env.*` but the example, for its file
tools and for a command that names the file (`cat`). It does not stop a command that reads the file
without naming it, such as `grep -r` from the root, or a script: search with `git grep`. A session
started inside an application's folder may not load the file.

## Agent Skills

Load only the skills that apply to your current task. The repository's skills are below; each
application lists its own (stack and guidance skills) in its guide.

### The Workflow Skills

From an idea to a merged PR, one issue per context window:
`/discover-idea` → `/review-idea` → `/plan-issue` → `/implement-issue` → `/ship-issue` → `/next-issue`.

One copy serves every application. A skill decides which app the issue belongs to and reads
that app's `AGENTS.md` § For the workflow skills for everything that differs: its gates, its
product and design documents, its design canvas, its copy context, its commit scopes, how to
see a change and the rules that bind its code.

- `.agents/skills/discover-idea/SKILL.md` — sweep one area for evidenced gaps (design vs. app, unbuilt design answers, disagreements); weighs nothing.
- `.agents/skills/review-idea/SKILL.md` — weigh a proposal before it becomes an issue; a well-argued no is a result.
- `.agents/skills/plan-issue/SKILL.md` — plan-mode implementation plan, saved to `~/.claude/plans/plan-issue-<n>-<slug>.md`.
- `.agents/skills/implement-issue/SKILL.md` — execute the approved plan on a feature branch; stops before the PR.
- `.agents/skills/review-implementation/SKILL.md` — the pre-PR review on its own (report-only), by the `implementation-reviewer` agent.
- `.agents/skills/ship-issue/SKILL.md` — review, PR, a second reading of the fixes, green CI, then ask and merge.
- `.agents/skills/next-issue/SKILL.md` — after the merge: aftermath, handoff, pick the next issue.
- `.agents/skills/run-issues/SKILL.md` — the top session over a GitHub project, an epic or several issues: what may run side by side, a session for each on the user's yes; reads no code.
- `.agents/skills/release-pr/SKILL.md` — cut a release: the `dev → main` PR, the deploy, the back-merge.

What the work settles that later work should know gets an entry in `docs/work-log/`, for any
application:

- `.agents/skills/log-work/SKILL.md` — write a numbered work-log entry, or log a change of direction from an earlier one; `/plan-issue`, `/review-idea` and `/next-issue` ask whether one is due.

### Design and Copy

Loops for decisions this repository does not own. Load when a screen, component or token needs
a decision from the design project, when a design document comes back with open questions, or
when user-facing Czech needs a copywriter. The design system is shared; each application has its
own design canvas, design project document and copy context, named in its guide.

- `.agents/skills/ask-design/SKILL.md` — brief the `ux-designer` agent, which answers and draws in the app's design project, read the answer back (`check`), retire settled questions (`tidy`).
- `.agents/skills/ask-copy/SKILL.md` — take strings through the copywriter in the shared room (`ai-dev-exchange`, a server in the user's own Claude Code configuration). Every thread opens with the whole of the app's copy context document.

### Modern Web Guidance

- `.agents/skills/modern-web-guidance/SKILL.md` — a search tool for current web platform practice, for every application. Load it before writing HTML, CSS or client-side JS; it says how to search and when it does not apply.

## Agent Rules

Mandatory conventions. Read the relevant rule file before acting, unless it has loaded by itself
(§ Claude Code Skills and Rules). A rule is one short
convention with a single trigger; guidance made of several references for one body of work,
such as building UI, is a skill (log 0014).

**A rule binds the folder it sits in.** The four below, in `.agents/rules/`, bind the whole
repository. The web's, in `apps/web/.agents/rules/` (`one-function-per-file`, `functional-style`,
…), bind the web alone. Publikace's, in `apps/publikace/.agents/rules/`, bind every Remix app and
the shared packages, never the web. Each guide lists the rules that bind its folder.

### Generic Guidance Examples

Applies when writing or editing a rule, a skill, or the conventions in an `AGENTS.md`.

Read `.agents/rules/generic-guidance-examples/RULE.md` before acting.

### Naming: No Abbreviations

Applies when naming any variable, function parameter, function, object, import alias or
callback argument, in every app and package.

Read `.agents/rules/naming-no-abbreviations/RULE.md` before acting.

### Self-Review Before PR

Applies when opening a pull request or requesting an automated review.

Read `.agents/rules/self-review-before-pr/RULE.md` before acting.

### Decide and Inform

Applies when about to ask the user an architecture, product, security or process question,
or which of several approaches to take, and before recommending or deciding where data lives, how
a process ends or how a screen is built: look first at how another app solves it.

Read `.agents/rules/decide-and-inform/RULE.md` before acting.
