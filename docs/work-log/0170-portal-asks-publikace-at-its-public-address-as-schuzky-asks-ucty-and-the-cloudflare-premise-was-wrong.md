# 0170. Portál asks Publikace at its public address, as Schůzky asks Účty; the Cloudflare premise was wrong

- Date: 2026-12-18
- Issues: #1507, #1505

## Context

Portál asks Publikace what waits for a person: `POST <SOURCE_URL_PUBLIKACE>/api/v1/portal/waiting`
(log 0168, log 0169). Both apps run in the one host process on the Fly machine (log 0084,
log 0109). Log 0169 and the comment on #1507 said the obvious production value,
`https://publikace.vednemesicnik.cz`, would leave the machine through Cloudflare, which refuses
datacenter addresses. On that premise #1507 first built an in-process fetch: the host would hand
every app a `fetch` that answered a request for another app of the process without leaving it.

The premise is false. Publikace's DNS record is DNS only, not proxied
(`docs/_deploy-to-fly.md` § Publikace, log 0092), so that the Apps Script jobs reach its API from
Google's datacenters. Every app's record is the same (`apps/ucty/docs/architecture.md` says so
that the other apps' servers reach it). Schůzky already asks Účty's status API at
`https://ucty.vednemesicnik.cz` with the plain `fetch` (`apps/schuzky/app/accounts/request-status.server.ts`).
Cloudflare fronts only the web's domain, which is why the smoke tests probe the Fly origin.

## Outcome

- Portál asks Publikace at `https://publikace.vednemesicnik.cz` with the plain `fetch`, as Schůzky
  asks Účty. The call leaves the machine and comes back to it through Fly's edge, on Publikace's
  own certificate. `PORTAL_SOURCE_URL_PUBLIKACE` is not secret and is set in the image. The source
  stays off until `PORTAL_SOURCE_SECRET_PUBLIKACE` is set (#1508).
- The URL is the one a card's link leads to, so Portál checks the link against the origin it
  really has (`apps/portal/app/sources/answer.ts`).
- The host hands its apps nothing new: `AppHost` stays `{ reportError }`.

## What follows

- A call between two apps of the host goes to the other app's public address, whatever the pair.
  It holds only while the callee's record stays DNS only. Proxying an app's record through
  Cloudflare would break its callers as it would break the Apps Script jobs and the per-IP limits.
- Nothing in the repository yet proves that the machine reaches its own app through Fly's edge.
  Schůzky's call to Účty is optional and may not be set in production. The go-live's smoke test of
  Publikace's card proves it (#1508). If it fails, the in-process fetch below is the way back.
- The call arrives with the machine's own address. Publikace limits nothing on this endpoint by
  address; an endpoint that does must not count a call from another app as a visitor's.
- The written design: `apps/portal/docs/architecture.md` § Sources and
  `docs/_deploy-to-fly.md` § Portál.

## Turned down

- **An in-process fetch through the host**, built first in #1507 and taken out before its PR. A
  request for a host of an app of the process would have gone straight to that app's handler. It
  was faster and independent of the record and the certificate. But it answered a problem that
  does not exist, added a contract to every app, and imitated `fetch` only in part: it followed
  no redirect, honoured no `redirect: 'error'`, decompressed nothing, and the body was no longer
  tied to the signal. It is the fallback if the call through Fly's edge proves not to work, or an
  app's record ever has to be proxied.
- **The Fly origin with the right `Host`** (`https://cz-vednemesicnik.fly.dev`): the card's
  origin check would refuse every card, since the source's origin would be the Fly one, and the
  TLS name would not match the host asked for.
- **The machine's own port or Fly's private network** (`http://localhost:8080`,
  `http://cz-vednemesicnik.internal:8080`): production refuses an `http:` source, and the origin
  would again not be Publikace's.
