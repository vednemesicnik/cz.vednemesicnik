# 0157. The Remix apps let a request's work finish when its visitor leaves

- Date: 2026-12-16
- Issues: #1491

## Context

Remix 3.4.0 changed how `remix/router` (`@remix-run/fetch-router` 1.1.0) treats `request.signal`.
When the visitor disconnects, the router no longer rejects at once while the handler keeps running.
It stops running further middleware and handlers, waits for the work in progress to settle, and
only then rejects with the abort reason. Remix's advice is to pass `context.request.signal` to the
work that should stop with the visitor, such as `fetch()` calls and database queries.

The Remix apps' outbound calls already carry a signal of their own: a timeout per call
(`AbortSignal.timeout`) in Publikace's Drive client (`apps/publikace/app/drive/http.server.ts`),
its job starter and its Google certificate fetch, and in Schůzky's Calendar and Groups clients.

## Outcome

No outbound call takes the request's signal. A call to Drive, Calendar, the Mailer, Apps Script or
Google stops on its own timeout and never because the visitor left. The request's work runs to its
end, and the router answers nobody once the visitor is gone.

## What follows

An action that writes to Drive is all or nothing (Publikace's `11c`,
[architecture](../../apps/publikace/docs/architecture.md)): when one step fails, the attempt moves
what it created to the bin. Aborting it midway on a disconnect would leave half of it behind, with
its cleanup cut off too. Schůzky writes a confirmed meeting's event first under an ID it chose (log
0134) and an e-mail that went cannot be taken back, so a stop in the middle leaves the database
and Google disagreeing. A visitor who closes the tab after a click therefore still gets what the
click asked for, as a visitor with a slow connection would.

A read-only call that costs real time and changes nothing, such as a long listing for a page, is
where the request's signal could be combined with the timeout (`AbortSignal.any`). That is the
reason to revisit, case by case, never across the board.

## Turned down

- **Passing `request.signal` to every outbound call**, as the release notes suggest: it trades a
  few seconds of server work for half-written Drive folders and events.
