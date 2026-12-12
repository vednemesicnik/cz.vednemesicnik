# 0139. Schůzky owns a confirmed meeting's texts, and knows its own change by an id on the event

- Date: 2026-12-12
- Issues: #1386

## Context

Once a date was confirmed, the meeting's page sent the organiser to Google Calendar to change the
title, description or place. The calendar is shared with the domain only to see, so they could not;
and a text changed there by somebody who can never came back to the meeting.

Log 0138 changes the event's date under its `etag` and recognises its own change after a lost answer
by the date itself. A text gives no such proof: Google does not promise to return it exactly as it
was sent, and somebody may have rewritten it since.

## Outcome

- **The calendar owns the date, Schůzky owns the texts.** The organiser changes them in Schůzky, the
  event first and the meeting second. A text rewritten in the calendar is neither read back nor shown
  as a difference.
- **Every change gets a random id**, stored with its texts before the call (`event_detail_changes`)
  and carried by the event as a private property. Whoever reads the event with that id knows the
  change landed.
- **The texts are written in one place, with the event's new `etag`**, by `takeFound()`. The direct
  answer, the read after a lost one, anybody's later visit and the nightly check all pass through it.
- **Only the fields the organiser changed are sent.** The form carries the texts it was drawn with. A
  hand edit of another field stays, a field the organiser typed over is overwritten.
- **A stored change is one that may still land.** It was sent under the event's stored `etag`,
  so its row goes once another is stored, or once the calendar refused it.
- **A form that comes back unsaved forgets the drawn text of the changed fields.** While a stored change
  may still land, the old text put back is sent even where the meeting says it already: the event's new
  `etag` then keeps the late change out.
- **Google's e-mails about a changed text are not counted or limited.** They reach only people the app
  has already invited within its own limits, so a loop repeats to the same people and finds no new ones.

## What follows

That a `patch` keeps the private property, that `events.get` returns it and that it survives an edit by
hand is to be checked with the real adapter (#1300), beside the checks of log 0138. If it does not,
comparing the event's texts is what is left. An event in the organiser's own calendar (#1357) can be
changed by hand by the organiser, so whether the texts are still Schůzky's alone is to be asked there
again. The current state is in `apps/schuzky/docs/architecture.md` § Changing a confirmed meeting's
details.

## Turned down

- **Edit rights on the calendar for organisers.** The meeting and the event would still disagree, and
  every organiser could change or delete everybody's events.
- **Reading the texts back from the event.** A description may come back as HTML, carries the app's own
  link and may be longer than the form allows.
- **Comparing the event's texts with those sent**, to know the change after a lost answer.
- **Storing nothing and only sending again.** It heals only when the organiser comes back.
- **A daily limit of changes per meeting.** It would refuse an organiser correcting a place, for a
  sender the organiser groups already vouch for.
- **Columns for the last change on `calendar_events`.** After two lost answers the first could not be
  recognised.
