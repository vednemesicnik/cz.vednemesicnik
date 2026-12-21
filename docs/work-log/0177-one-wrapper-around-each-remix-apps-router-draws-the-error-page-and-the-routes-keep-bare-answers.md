# 0177. One wrapper around each Remix app's router draws the error page, and the routes keep their bare answers

- Date: 2026-12-21
- Later: 0178
- Issues: #1527

## Context

The four Remix apps answered every 404, 403 and 500 with a bare English line. The answers are
written in over a hundred places (`notFound()`, `new Response('Forbidden', …)`), and the 500 in the
`catch` of each app's `*.server.ts`, where neither the session nor the database can be relied on.

Two facts about the browser runtime shaped the rest. Remix's `defaultResolveFrame` throws on every
5xx, HTML or not, so a page change that fails leaves the old page under the new address. And it
commits every HTML 4xx, so a refusal that was dropped as plain text starts to replace the page on
screen the moment it becomes a page.

## Outcome

- **One place per app.** `answerWithErrorPages()` (`packages/server-kit`) wraps `router.fetch` and
  turns a `text/plain` 403, 404 or 405, and anything thrown, into `ErrorPage` (`packages/ui`). The
  routes keep their short answers, and a page an app draws itself is HTML and passes through.
- **A person is told from a script by `Accept`.** A browser and the runtime both name `text/html`;
  a script's `fetch` and another app's server do not, and get the bare line.
- **The page depends on nothing that may have failed.** It has no header with the signed-in
  person, and where it leads is decided from the address, the status and whether a form was sent (`app/error-way.ts`),
  so nobody without an account is led to a sign-in from a guest's, an applicant's or an author's
  address.
- **The page on screen wins where it says a failed send itself.** `resolvePage`
  (`packages/ui/public/resolve-page.ts`), the `resolveFrame` of all four apps, shows the error page
  after a page change, but keeps the page on screen when a reload in the background failed and when
  a watcher of `page-change-failures.ts` says that a send did, because that page still holds what
  the person has written.
- **A form that carries a written text and has no such watcher loads a whole page**
  (`data-rmx-document`), as Schůzky's vote and Žádosti's decline: a send within the page to its
  own address leaves no step in the history, and a step back within the page draws the form empty,
  so the browser could not return to the text.

## What follows

- A new route answers a bare refusal and gets the page. It draws one of its own only when it has
  more to say.
- When Portál, Schůzky and Žádosti take the page-change failure over from Publikace (#1600), their
  failed sends keep the page by themselves, with no change here.
- 400, 401, 409 and 413 stay bare: a script or a forged form meets them.

## Turned down

- **A helper called by each route.** Over a hundred calls to change, and the next route would
  forget it.
- **A middleware in the router.** It would not see what the router throws, nor stand outside the
  session's own failure.
- **Telling a page by `Sec-Fetch-Dest`.** The runtime's own requests say `empty`, as a script's do.
- **Always showing the error page after a failed send.** Tried in the browser: the page took the
  written text with it.
