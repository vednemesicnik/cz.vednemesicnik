# 0129. A guest's meeting cookie holds its link's token, and one resolver turns every token into an invitee

- Date: 2026-12-11
- Issues: #1352
- Later: 0131

## Context

A guest without a domain account opens their Schůzky meeting through the personal link in the
invitation (`apps/schuzky/docs/security.md` § Guests and their links). The link stores no expiry
(#1350): its end moves with confirmation, cancellation and edited dates, none of which is stored
yet (#1355, #1356). _Poslat odkaz znovu_ needs limits per address and per IP that hold for any
address, invited or not. Účty already counted such limits in `limit_events` and read the client's
IP from `Fly-Client-IP`. A later issue (#1371) will send confirmation links into the same route.

## Outcome

- **The meeting cookie holds the link's token, signed**, for the path `/m/{key}` until the link's
  derived end. Every request resolves it again through `createGuestLinkStore().resolve` in
  `apps/schuzky/app/data/guest-links.server.ts`, so a revoked or ended link closes its cookie as
  well: the page answers 410 with its reason (the newer link when it was replaced) and forgets
  the cookie.
- **`resolve` is the one place a token becomes an invitee.** #1371 adds a step there for a
  confirmation token: on first opening it inserts a `guest_links` row with the same hash. The
  cookie, the vote and the revocation then work unchanged.
- **The link's end is derived** by `guestLinkEnd` in `apps/schuzky/app/domain/guest-link-end.ts`:
  14 days after the end of the last proposed date, on the Prague wall clock. Until #1355 and #1356
  store what they need, a confirmed meeting's links end with its last proposed date and a
  cancelled meeting's at once.
- **The limits are Účty's mechanism, moved into the server kit.** `limits.server.ts` (generic over
  each app's kinds) and `client-address.ts` live in `packages/server-kit`. Schůzky's keys are an
  HMAC-SHA-256, under a key derived from the session secret, of the meeting and address and of
  the IP, so no address or IP is stored, and rows older than an hour are swept on each request
  until Schůzky has jobs (#1301).
- **One guest's link is sent again at most 3 times in 24 hours**, counted from `notices`; past
  that, and past the organiser's 300 a day, the card is the same and nothing is sent, so whoever
  knows a meeting and an address can neither fill the guest's inbox nor spend the organiser's day.
  The e-mail leaves after the answer, so an invited address answers no slower than a stranger's.
- **The guest gives a name with the first vote**, stored on the person and kept for their later
  meetings. The guest's CSRF token and toasts live in an anonymous session beside the meeting
  cookie. A guest's form whose token was lost goes back to `/m/{key}`.

## What follows

- #1371 plugs its confirmation link into `resolve`.
- #1355 and #1356 change `guestLinkEnd` once the confirmed date and the cancellation time are
  stored.
- #1358 must keep the calendar estimate from a guest: `overviewFor` has no audience yet, because
  no estimate exists, and a guest sees _bez hlasu_ for a domain user who has not voted.
- #1297: `Fly-Client-IP` is the visitor only while Schůzky's DNS record is not proxied by
  Cloudflare.

## Turned down

- **The session as the guest's access**: fixed at 7 days, and one cookie for every meeting, where
  a link opens one meeting as one address.
- **A signed link id in the cookie**: a confirmation link (#1371) would need a second lookup.
- **Counting the link-again e-mails outside the organiser's 300 a day**: the cap protects the
  mailbox, whoever the e-mail is for; the daily cap per guest bounds what a stranger can spend.
- **Counting the per-address limit in `notices`**: it cannot hold an address nobody invited, so
  the limit would tell who is invited.
