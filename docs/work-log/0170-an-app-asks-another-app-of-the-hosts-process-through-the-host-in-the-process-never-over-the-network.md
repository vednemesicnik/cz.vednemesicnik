# 0170. An app asks another app of the host's process through the host, in the process, never over the network

- Date: 2026-12-18
- Issues: #1507, #1505

## Context

Portál asks Publikace what waits for a person: `POST <SOURCE_URL_PUBLIKACE>/api/v1/portal/waiting`
(log 0168, log 0169). Both apps run in the one host process on the Fly machine (log 0084,
log 0109). The obvious production value, `https://publikace.vednemesicnik.cz`, would send the
call from the machine to the public domain. Cloudflare fronts that domain and refuses datacenter
addresses, which is also why the deploy's smoke tests probe the Fly origin. Portál waits at most
half a second for an app in the process, and any answer but a 2xx pauses the source for a minute.

Portál uses the source's URL twice. It sends the question there, and a card's `href` must be on
that URL's origin (`apps/portal/app/sources/answer.ts`), so a card cannot lead elsewhere.

## Outcome

- The host hands every app it starts a `fetch` (`AppHost.fetch` in `server/start-app.ts`, made by
  `server/create-in-process-fetch.ts`). A request for a host of an app in the process goes to
  that app's handler as it is, raced against the request's signal so a timeout still holds.
  Anything else goes out through the global `fetch`.
- Portál asks its sources through it (`createPortal(environment, { fetch, reportError })`).
  `PORTAL_SOURCE_URL_PUBLIKACE` is Publikace's public address, `https://publikace.vednemesicnik.cz`.
  It is not secret, so it is set in the image. The source stays off until
  `PORTAL_SOURCE_SECRET_PUBLIKACE` is set (#1508).
- The URL stays the public one, so the card's origin check and the rule that production asks only
  `https:` hold unchanged. Nothing about the call depends on DNS, TLS or the Fly origin.

## What follows

- Every app of the host can reach another app of the process the same way. Účty or Schůzky as
  Portál's sources, or Schůzky asking Účty, need only their public address. A source outside the
  process, such as an Apps Script, goes out over the network as before.
- The called app sees the request as it was sent: no `Fly-Client-IP` and no client address. An
  endpoint that limits by address must not count a call from the process as a visitor's.
- A Publikace that failed to start answers its own 503 in the process, and Portál pauses the source
  for a minute, as for any refusal.
- The written design: `apps/portal/docs/architecture.md` § Sources and § The stack and where it
  runs, and `docs/_deploy-to-fly.md` § Portál.
- A reason to revisit: the apps leaving the one process (a machine or a Fly app of their own).
  The call would then need the Fly private network, and its own way to keep the public origin.

## Turned down

- **The Fly origin with the right `Host`** (`https://cz-vednemesicnik.fly.dev`): the card's origin
  check would refuse every card, since the source's origin would be the Fly one. The call would
  still leave the machine and come back through Fly's edge over TLS, with an SNI that names
  another host.
- **The machine's own port or Fly's private network** (`http://localhost:8080`,
  `http://cz-vednemesicnik.internal:8080`): production refuses an `http:` source, the origin
  would again not be Publikace's, and it would still be a socket for a call inside one process.
- **The public address through Cloudflare** with an allow rule for the machine: it would tie the
  call to the zone's settings and to a Fly egress address that can change, for a call that never
  needs to leave the process.
