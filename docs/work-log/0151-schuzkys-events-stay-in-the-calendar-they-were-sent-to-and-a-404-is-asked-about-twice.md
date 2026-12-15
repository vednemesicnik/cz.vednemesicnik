# 0151. Schůzky's events stay in the calendar they were sent to, and a 404 is asked about twice

- Date: 2026-12-14
- Later: 0152
- Issues: #1449, #1443, #1300

## Context

The confirmation, the change and the cancellation of a date (logs 0134, 0137–0139) were built on a
fake calendar, on what Google's documentation says and on guesses where it says nothing. #1449
connected them to the real one, after trying each guess on events that were deleted afterwards. The
answers are in [google-workspace.md](../../apps/schuzky/docs/google-workspace.md#calendar-events).

Most guesses held: `patch` obeys `If-Match`, a private property comes back, an empty place clears the
old one, the calendar is the organiser. Four facts were new:

- an event that never existed and a calendar the app cannot see give the same 404;
- free/busy answers for 20 calendars unless asked for more, and gives the rest an error beside an
  empty list of busy times;
- a deleted event refuses a change with 412, not 410;
- Google Calendar draws the description as HTML.

## Outcome

**An event belongs to the calendar its attempt was sent to**: the calendar's id and name are stored
before Google is called, and every later read, change and delete goes there, whatever is picked since.

**A read that gets a 404 asks for the calendar too**, for the account's right alone. Only when the
calendar answers is the event _missing_, which lets a retry send it again. Otherwise the calendar is
unavailable and nothing is decided.

**A failed write says what helps**: _refused_ where trying again may, _unavailable_ where somebody has
to mend the account or the sharing, _lost_ wherever the app cannot tell, a 5xx included.

**An attempt waits for the last sending whose answer was lost.** When Google refuses it sent again, the
event of that earlier sending may still appear, so for five minutes after it the attempt stays and the
answer is still _lost_. The same holds when its date begins meanwhile.

**A calendar without Meet is confirmed into without Meet**, knowingly: the dialog says so before the
click, and when Google refuses first, the app corrects what it remembers and says so then.

**The description is sent escaped**, so people read in Google what the organiser typed.

## What follows

- What guests and colleagues see, and what a manager's edit does to the private property, is #1450. So
  is the time of a page that waits for Google and sends many e-mails.
- The refusal of Meet was tried with a kind of conference no calendar allows, since every calendar at
  hand has Meet. Its 400 does not name Meet, so the adapter asks the list of calendars, and a
  refusal it cannot explain so stays _refused_.
- A calendar deleted for good, or no longer shared, leaves its confirmed meetings as they were: nobody can
  move or cancel them in the app, and the nightly jobs report it. The way out is to share the calendar again;
  giving up such an event by hand is not built, since nobody has needed it.
- Formatting in a description would need a decision of its own: it is plain text in the app.

- The domain shares its calendars inside in full, not free/busy only as log 0149 took it to, and that
  stays: the association keeps no such secrets from itself. So of the two things that log says keep
  people's events unread, only one holds, that the app never asks.

## Turned down

- **Taking a 404 for a missing event**: after a lost sharing the retry would send the event again, and
  once the calendar is back people could be invited twice.
- **The calendar picked now for every event**: after another pick, a change or a cancellation would
  look for the event where it never was.
- **Refusing to pick a calendar without Meet**: meetings in person need none.
- **Narrowing the domain's sharing to free/busy**: it would take from colleagues what they can see
  today, and the app does not need it.
- **Stripping tags from the description** instead of escaping them: it would lose what somebody typed,
  such as `<jméno>`.
