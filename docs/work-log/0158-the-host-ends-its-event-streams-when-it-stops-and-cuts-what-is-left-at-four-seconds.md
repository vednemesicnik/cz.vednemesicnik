# 0158. The host ends its event streams when it stops, and cuts what is left at four seconds

- Date: 2026-12-17
- Issues: #1492

## Context

The host closed its server by hand (`server/register-shutdown.ts`): `close()`, the idle
connections closed, and a four-second grace period that ended in `process.exit(0)` over
whatever was still open. The administration's event stream never ends by itself, so every stop
with an administration page open waited the whole grace period (log 0092). Remix 3.4 brought
`serve()` to `node-fetch-server` (#1491): `stop()` drains a server and closes the connections
that never sent a request too, and `stop(true)` cuts every connection, or escalates a drain
already under way.

## Outcome

The host and the Remix apps' own servers listen through `serve()`. The host wraps every
`text/event-stream` response it answers (`server/event-streams.ts`) and ends them all as a stop
begins: each body closes as a finished response and its source is cancelled, which runs the
web's own cleanup, and the browser's `EventSource` reconnects to whichever server answers next.
The server then drains, beside each app's `close()`. At four seconds what is still open is cut
with `stop(true)`, and at four and a half the process exits whatever is left, inside Fly's
five-second kill timeout.

An app run alone (`server.ts`, `scripts/fake-app.ts`) runs on a developer's machine, so its stop
cuts every connection at once with `stop(true)`.

## What follows

A deploy with an administration page open no longer waits out the grace period, and a
`[server] open requests outlived the grace period` line means a request that really took longer
than four seconds, such as a Drive action. A new kind of response that never ends is either an
event stream, which the wrapper ends, or needs the same treatment; otherwise every deploy waits
for it again.

## Turned down

- **Exiting over open sockets**, as before: the requests in flight ended without an answer,
  and the event stream always held the stop for the whole grace period.
- **Letting the drain wait for the event streams**: four seconds of every deploy, for a stream
  the browser reopens anyway.
- **Ending the streams inside the web**, where they are made: the web is a build the host imports,
  and it knows nothing about the process's signals.
