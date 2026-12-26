# 0217. The Remix apps share one browser entry, and a first version's gate stands outside the error pages

- Date: 2026-12-26
- Issues: #1844

## Context

Úkoly is the fifth Remix app. Its skeleton would have been the fifth copy of
`app/actions/public/entry.ts`, which starts the browser runtime and differed between the apps only in
its comment, and of `app/shared-packages.test.ts`, which was the same in all of them. Log 0114 kept
such pieces per app until a change had to be made in every copy at once; the error page (log 0177)
was one.

Portál held its unreleased first version back by a middleware inside its router. Since then the kit
draws an error page for a person wherever the router answers a bare 404, so a gate there would show
Úkoly's name in production, on a page whose stylesheet the same gate refuses.

## Outcome

- **The browser entry is `packages/ui/public/entry.ts`**, and the kit's `createAppAssets()` names it
  itself. An app has no entry and no option to name one.
- **One root test holds the one copy of `remix`** for every app and both packages
  (`server/shared-dependency-versions.test.ts`).
- **`releaseGate()` wraps the app's finished `fetch`**, outside `answerWithErrorPages()`, so that
  production answers a bare 404 to everybody.

## What follows

- An app that needs its own code in the browser on every page adds an island, not a second entry.
- The gate stays in Úkoly, the only app without a first version. A next new app is the reason to
  move it into the kit.
- What an app still keeps of the skeleton is thin: its name, port, paths and way on, handed to the kit.

## Turned down

- **A `startPage()` each app's entry calls**: five files of one line, and nothing for an app to say in
  them.
- **The gate as a middleware that marks its answer** so the error pages leave it alone: a second
  contract between the kit and an app, for a gate that goes with the first version.
