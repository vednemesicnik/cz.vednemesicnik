# 0173. The web becomes one Remix app, the administration first, both halves on its one Prisma client, and turns to semver with it

- Date: 2026-12-20
- Issues: #1608, #1609, #1576

## Context

The web (`apps/web`) runs on React Router v8 with Prisma, while Publikace, Účty, Schůzky and
Portál run on Remix 3 and share `packages/ui` and `packages/server-kit` (logs 0101, 0103). What
those packages hold does not reach the web: the Google sign-in and the silent sign-in across the
apps (logs 0161, 0171), group membership, Portál's sources (log 0168), the design system's
components. Each would have to be written a second time for React Router. The web's stack carries
debts of its own besides: #1180 (a Prisma override), #185 (nonce CSP blocked by React Router),
#1574 (React and view transitions), #1116 (the administration drifting from the design system).

The administration is about 800 of the web's roughly 1,000 route files under `app/routes/`, and
signs in by password, magic link, passkey, emergency link with TOTP, and Google.

## Outcome

**The web becomes one Remix 3 app, rewritten gradually from late 2027: the administration first,
the public site after it.**

- **One process, split by path.** The host already serves the web as a function from `Request`
  to `Response` (log 0084). During the transition it hands `/administration` to the Remix half and
  everything else to the React Router build. Sessions belong to the Remix half; the public site
  keeps none.
- **Both halves use the web's one Prisma client and schema.** There is no second writer, no second
  schema and no hand-written SQL over Prisma's tables. Prisma owns the schema and its migrations
  until the public site is rewritten; whether the finished web keeps Prisma or moves to the
  server kit's data layer is #1576's question.
- **With the administration, sign-in is through Google alone.** Password, magic link, passkey,
  emergency link and TOTP go. No emergency way in remains: while Google fails nothing can be
  published, though the site keeps serving, as Publikace already accepts.
- **The main administrator is named by a preset e-mail**, as Publikace's `INITIAL_ADMIN_EMAIL`,
  in place of the Owner from the seed. There is still exactly one (log 0003).
- **The administration answers Portál** as a source, signed as the other sources are.
- **The release that ships the Remix administration is `web-v2.0.0`**, and the web is tagged by
  semver from then on, as the other apps are; its date tags (log 0089) count as version 1. The
  administration is something its editors have to relearn, which is what a major means. Until
  that release the web keeps its date tags. The milestone `web-v2.0.0` holds the work, the one
  milestone of an app that is still tagged by date.

## What follows

- Before the other sign-in methods are turned off, every active user of the administration must
  have an account on the domain, checked in production. A user without one is the reason to keep
  a second method.
- Work that does not need Remix does not wait for it: authors synced from Publikace's roster, with
  `/editorial-board` reading the web's own database (#1589), and article drafts sent by Publikace
  from final versions (#1609).
- The switch to semver is made in `scripts/release-version.ts` in the PR that ships the
  administration, with the web's `AGENTS.md` (§ Issue weighing) and `docs/_workflow-skills.md`
  (§ Planning a version), which both say the web has no milestones.
- Entries about the administration's sign-in (logs 0011, 0040, 0062) describe what the rewrite
  removes; they hold until it does.
- A reason to revisit: a Remix release that makes an incremental move inside one app harder than
  a path split, or a user of the administration who cannot have a domain account.

## Turned down

- **The administration as a separate Remix app that owns the database, with the public site
  reading from it.** Two applications over one SQLite file, or a public site depending on a
  second app's API to render, buys nothing a path split in one process does not give.
- **The Remix half writing through `node:sqlite` while React Router writes through Prisma.** Two
  writers over one file bypass the Remix apps' write queue (log 0113), and Prisma stores SQLite
  dates its own way, a trap for code that did not write them.
- **Keeping React Router and porting the shared packages to it.** It pays the two-stack cost for
  good, and the rule that code moves into a package when a second app needs it would carry a
  second copy of every piece instead.
