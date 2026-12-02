# Architecture

How the portal is built and how it asks the other apps. What it does: [product.md](product.md).

**Status: draft of 1 Dec 2026.** What is settled is the shape: the stack, the sign-in and the
contract with the sources. The data model is written with the first issue that stores anything.

## Context

```mermaid
flowchart LR
  P[Person on the domain] -- browser --> PORTAL
  subgraph Fly["Fly app cz-vednemesicnik, one process"]
    PORTAL["Portal<br/>portal.vednemesicnik.cz"]
    PUB["Publikace"]
    UCTY["Účty"]
    SCH["Schůzky"]
  end
  subgraph Google["Google Workspace"]
    OAUTH["Google sign-in<br/>the portal's own Internal client"]
    GM["SCRIPT__Auth__Group_Membership"]
    SHEETS["Sheet scripts<br/>membership, editorial board, donations"]
  end
  PORTAL --> OAUTH
  PORTAL -- signed --> GM
  PORTAL -- "signed query" --> PUB
  PORTAL -- "signed query" --> UCTY
  PORTAL -- "signed query" --> SCH
  PORTAL -- "signed query" --> SHEETS
  PORTAL -. "links" .-> PUB
  PORTAL -. "links" .-> UCTY
```

## The stack and where it runs

As Účty ([../../ucty/docs/architecture.md](../../ucty/docs/architecture.md)):

- **Remix 3**, server rendering, Node 26, `node:sqlite`, the design system and components from
  `packages/ui`, the server code from `packages/server-kit`;
- `createPortal(environment, { reportError })` behind the host on `portal.vednemesicnik.cz`, its
  variables `PORTAL_<name>`, its database `/data/portal.sqlite` beside the others;
- semver versions, `portal-v1.0.0` first, the whole app behind its release gate until then.

## Sign-in and groups

- **Google sign-in with the portal's own Internal OAuth client**, the mechanism from
  `packages/server-kit` (moved there by Účty's #1177): code flow with `state` and PKCE,
  `email_verified`, `hd` equal to `AUTHORIZED_DOMAIN`. Every account on the domain may sign in.
- **No sign-in shared across the subdomains.** A session cookie on `.vednemesicnik.cz` would reach
  the web and every app; each app keeps its own client and session, so a leak of one does not
  touch another. Signing in to an app the portal links to is one choice of account while the
  Google session lasts.
- **Groups through `SCRIPT__Auth__Group_Membership`**, as Publikace and Schůzky ask it: which of
  the groups listed in Settings (`vsichni@`, `sefredaktorstvo@` today) the account is in. The
  answer is cached for the session's request and read again at the next sign-in.

## Shared guides

The one part of the portal that answers without a session. A shared guide has an address of its
own, readable by anybody who has it; every other path needs the session.

- **Read only**: the public path renders a guide and nothing else: no form, no dashboard, no list
  of the other guides. Writing a guide needs the session of a member of the association.
- **Not indexed**: the public path answers with `X-Robots-Tag: noindex` and the page carries
  `<meta name="robots" content="noindex">`, so a shared guide reaches only those it was sent to.
- **The old address keeps working**: the host answers `dokumenty.vednemesicnik.cz` with a
  permanent redirect to the shared guides, so links sent out while the guides were on GitBook
  still open. GitBook's site and its DNS record go once the redirect stands.

## Sources

**The portal never reads another app's database or sheet** (decided 1 Dec 2026). Reading it
directly would tie the portal to the other app's schema, copy its derived states (Účty's request
is _Čeká_ by its timestamps) and duplicate its rules of who may see what. Each source answers one
question instead:

```
POST <source>/api/v1/portal/waiting        HMAC envelope, the estate's
{ "email": "jana.novakova@vednemesicnik.test" }
→ { "cards": [ { "kind": "requests", "count": 2, "oldestAt": "2026-11-28T09:14:00Z", "href": "https://…" } ] }
```

- **Signed with a secret per source** (`PORTAL_SOURCE_SECRET_<SOURCE>` on the portal's side, the
  portal's own secret on the source's side), the envelope Účty's status API uses: HMAC-SHA256 over
  the timestamp and the payload, a window of minutes.
- **The source applies its own rules** to the address and answers an empty list for anybody it
  would show nothing.
- **Counts, a time and a link, never names or contents**, so no personal data of an applicant or a
  donor reaches the portal.
- **Short timeouts and a cache.** An app in the process answers in milliseconds; an Apps Script
  source can take seconds, so its answer is cached for minutes and the dashboard renders without
  waiting for it. A source that fails shows as unavailable on its card, where its last answer
  for that address put it; with no earlier answer, nothing shows.
- A progress card (Publikace's issue) uses the same endpoint with its own `kind`.
- A card may carry `dueOn`, the nearest deadline as a day, in place of or beside `oldestAt`, for
  a source whose items have one (Úkoly).

## What it keeps

The portal's own database holds only what is its own: sessions, Settings (administrators, which
group opens which section), the links, the guides with who changed them and when, and the last
answer of each source for each address (kind, count, time and link, no names), so a source that
fails keeps its card in place as unavailable ([product.md](product.md) decision 14). The media
partnerships and the events stay on Google Drive and are only linked; the tasks are
[Úkoly](../../ukoly/docs/architecture.md)'s, asked as a source.
