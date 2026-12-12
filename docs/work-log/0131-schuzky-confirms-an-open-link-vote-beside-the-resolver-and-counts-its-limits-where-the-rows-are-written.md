# 0131. Schůzky confirms an open-link vote beside the resolver, never inside it, and counts its limits where the rows are written

- Date: 2026-12-11
- Issues: #1375

## Context

The open link (log 0130, #1371) lets anybody who holds it send a name, an address and a vote; the
vote counts only once the link of a confirmation e-mail is opened. Log 0129 planned that link as a
step inside `resolve` in `apps/schuzky/app/data/guest-links.server.ts`: on first opening it would
insert a `guest_links` row with the confirmation token's hash. But `resolve` also runs for every
request that carries a guest's meeting cookie (`viewerFor`). A step there that adds an invitee
would add back an invitee the organiser removed in `17h` (#1354), whose `guest_links` rows cascade
away, the next time their old cookie came in.

The form also lets anybody make the association's mailbox send to any address (review finding
S-01), so it needs limits of its own, apart from the organiser's 300 a day (log 0126).

## Outcome

- **`confirm` stands beside the read-only `resolve`.** Only the personal link's handler
  (`/m/{key}/i/{token}`) calls it, before `resolve`; the cookie path never does. In one
  transaction it looks the hash up in `guest_links` first (a double click or a link scanner racing
  the person gets the meeting, not a refusal), then reads the pending vote, refuses it when the
  meeting is past voting, its open link was turned off or replaced, the row was replaced by a
  newer one, or a new address would pass 60 invitees; otherwise it adds the person only when new,
  the invitee when new (`arrived_via 'open-link'`), writes the vote, marks the row confirmed and,
  for a guest, inserts `guest_links` with the same hash. From then on the token is an ordinary
  personal link. A domain address goes through the Google sign-in instead of a cookie.
- **A pending vote is a row of its own**, `pending_votes`, never a vote nobody sees: the vote
  tables hold only what counts.
- **The limits count where the rows are written.** One e-mail per address per meeting every 5
  minutes, counted from `pending_votes` (replaced rows count); 100 a Prague day per meeting,
  counted from `notices` of the kind `vote-confirmation`; both inside the transaction that writes
  the pending row and its notice, so two sends at once cannot both slip under. The 20 an hour per
  client IP lives in `limit_events` (`open-client`), since no row of the vote holds an IP.
- **`notices` was rebuilt** to take the kind `vote-confirmation` with no invitee, the one kind
  allowed none, and `noticesSince` leaves it out of the organiser's 300.
- **The honeypot moved into the shared packages** (`packages/server-kit/form-stamp.server.ts`,
  `packages/ui/public/form-stamp-fields/`), signed per form, since Schůzky is the second app to
  need it.

## What follows

- The nightly retention (#1360) deletes the pending votes that can no longer be confirmed.
- Anything else that turns a token into an invitee belongs beside `resolve` too, called by the
  handler that receives the token, never inside the resolver the cookie runs.
- `docs/security.md` § The open link and `docs/architecture.md` § Someone votes through the open
  link in `apps/schuzky` describe the current state.

## Turned down

- **A step inside `resolve`**, as log 0129 planned: the cookie path would add back a removed
  invitee.
- **Counting the per-address and per-meeting limits in `limit_events`**, as the guest link's
  _Poslat odkaz znovu_ does: a counter written apart from the row it limits can be passed by two
  sends at once, and the rows already hold the count.
- **Pending votes as votes with a flag**: every reader of the votes would have to remember to leave
  them out.
