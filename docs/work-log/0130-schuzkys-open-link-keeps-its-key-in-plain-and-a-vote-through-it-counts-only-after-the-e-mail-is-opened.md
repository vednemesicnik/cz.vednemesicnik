# 0130. Schůzky's open link keeps its key in plain, and a vote through it counts only after the e-mail is opened

- Date: 2026-12-11
- Issues: #1371, #1375

## Context

Schůzky invites only by address: every invitee gets a personal link to an address the organiser
typed (log 0129). The association agrees many meetings in a group chat or a mailing list, where
the organiser knows the group but not every address. Doodle answers that with one link for the
whole group; Schůzky still needs an address, since the Google Calendar invitation goes to it once
a date is confirmed. The design is canvas page `17 Otevřený odkaz` (`17a`–`17h`), its wording
settled by the copywriter.

## Outcome

- **One open link per meeting, off by default**, at `/m/{key}/o/{token}`. The organiser turns it
  on when creating the meeting or later from ⋯, copies it at any time, issues a new one or turns
  it off, only while voting. `open_links` keeps one unrevoked row per meeting through a partial
  unique index, and a new link revokes the previous one in the same transaction.
- **The key is kept in plain**, as Publikace's `links.key`, so the organiser can copy it again.
  The link is made to be posted; holding it lets someone send the visitor's form, and nothing
  counts without the e-mail.
- **A visitor's vote counts only once the visitor opens the link of a confirmation e-mail** (#1375).
  Until then nobody sees the vote or the person, the organiser included, and the form answers the
  same for every address, so nothing tells who is invited.
- **A signed-in domain member joins at once**, with no e-mail: an invitee with
  `invitees.arrived_via = 'open-link'`, counted against the 60 in the transaction that adds them.
  A signed-out visitor goes to the Google sign-in until #1375 draws the form.
- **Votes are hidden by default while the link is on**, since anybody may hold it.
- **The request log** writes `/m/{key}/o/…`, and the sign-in pages without their query, whose
  `redirectTo` carries the link through the sign-in.
- **Split when planned:** #1371 builds the organiser's side, the link and a member's join; #1375
  the visitor's form, the confirmation e-mail and recording the vote, through a `confirm` beside a
  read-only `resolve` (#1375 § Decided, a change from log 0129); the removal of people who came
  through the link (`17h`) lands with #1354.

## What follows

- #1375 records a confirmed vote through `confirm` in `apps/schuzky/app/data/guest-links.server.ts`,
  beside `resolve`, which stays read-only.
- #1355 sets `guestsCanSeeOtherGuests = false` on the event of a meeting that had an open link.
- A reason to revisit the key in plain: the link starts to grant more than sending a form or
  joining as a signed-in member.
- The current state is in `apps/schuzky/docs/security.md` § The open link and
  `apps/schuzky/docs/product.md` § People.

## Turned down

- **A hashed key**, as the guest links have: the organiser could not copy the link again, and the
  link is meant to be posted anyway.
- **A vote counted when the form is sent**: anybody holding the link could vote under any name and
  address, and the calendar invitation would go to an address nobody proved.
- **More than one open link per meeting**, and an open link for a meeting past voting.
