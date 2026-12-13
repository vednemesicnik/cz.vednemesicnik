# 0134. Schůzky confirms a date by creating the event first, under an id it chose

- Date: 2026-12-11
- Later: 0138, 0139, 0141
- Issues: #1355

## Context

#1355 lets the organiser confirm a date into the association's calendar. Google sends the
invitations when the event is inserted (`sendUpdates=all`), so a second insert sends them twice.
An answer can also be lost after Google has created the event. `architecture.md` § Confirming a
date asked for the event first and the state second. It did not say how a retry finds an event
whose answer never came. Log 0133 made `move()` the only write of a meeting's state.

## Outcome

- **The app chooses the event's id** (32 characters of base32hex) and saves it as a pending row
  of `calendar_events` before `events.insert`. A retry reads that id first. A found event finishes
  the confirmation. An id Google has never held (404) is sent again exactly as it was, date and
  Meet included, so an insert still on its way lands as the same event; only an event deleted in
  the calendar frees the attempt for a new id. Meet's `requestId` only keeps the conference from
  being made twice.
- **An attempt younger than 60 s is in flight**, and a second confirmation calls nothing. Once an
  attempt is older, a read that fails answers as the lost answer did, since the earlier attempt
  is still unknown.
- **Opening the meeting only reads**, and only for an invitee or the organiser. A pending attempt
  whose event exists is finished by such a visit; when it finishes the organiser's own attempt
  first, the organiser's request still answers _Termín je potvrzený._ Only _Potvrdit a pozvat_
  inserts.
- **The row and the meeting move together** in one transaction. When `move()` refuses (the
  meeting stopped waiting for its date), the row's change rolls back too.
- **After confirmation the calendar holds the date.** Opening the meeting reads the event with
  its `etag`, also after the stored end. A moved event gives the new start and end (_změněno v
  kalendáři_), never the title, description or place. A deleted event leaves the row as a
  tombstone and sends the meeting back to _Vyberte termín_, unless the stored end has passed. The
  tombstone goes when a date is confirmed again or voting is extended.
- **Voting ends with the confirmation**: a later deadline becomes the day of the confirmation.
- **Only dates that have not begun lead** while the organiser still chooses. A begun date reads
  _už začal_ in place of _Vybrat_.
- **The dialog's errors answer 400** (in flight: 409). The browser's runtime drops a 5xx page,
  and its sentence with it.

## What follows

#1357 adds the organiser's own calendar to the same dialog and the same pending row. #1300 swaps
the fake for the real Calendar API as `schuzky.app@`. The nightly read of confirmed events and
the reminder after a deleted event belong to the jobs (#1360). _Změnit termín_ on a confirmed
meeting has an issue of its own. `apps/schuzky/docs/architecture.md` § Confirming a date and
§ Keeping the event honest hold the current state.

## Turned down

- **Meet's `requestId` as the retry key.** It deduplicates the conference, not the event, so a
  retry would still insert a second event and send every invitation again.
- **Opening the meeting inserts after a lost answer.** A page view would then send invitations
  nobody pressed a button for.
- **Taking the title and place back from the calendar.** The app owns them until confirmation,
  and the organiser's sentence says they change in Google Calendar afterwards.
