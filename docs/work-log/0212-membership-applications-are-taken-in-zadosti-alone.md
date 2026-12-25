# 0212. Applications for membership are taken in Žádosti alone

- Date: 2026-12-25
- Issues: #1803

## Context

The web took applications for membership and wrote them into a sheet through a script, while Žádosti could already take and
decide them, hidden in production. What Google does with the app's writes was known from its documentation only (logs 0209,
0211), so it was tried before the kind opened: with the real account `zadosti.app@`, on a copy of the members' sheet, in a folder
of its own on the same shared drive, with made-up people.

## Outcome

- **Žádosti alone takes an application.** The web's old addresses redirect there for good, a form being sent included, and
  the web keeps none of its code. An application begun on the web starts again.
- **The kind has no release gate.** Production does not start without the account's variables, and the form answers 404 until
  a group is set in Settings, as a donation's does.
- **The phone goes into the sheet without spaces**, with its country code, whatever the applicant typed.
- **Google does what the recording relies on:**
  - a shared drive stores a file under an ID given out beforehand, and refuses a second one under the same ID;
  - the sheet refuses a row whose mark is taken, and nothing of the request is written;
  - a new row lands under the last one with anything in it, also when a person left that one incomplete, and leaves
    the others as they were;
  - a new link lands in the same member's row after the sheet was sorted, and no other cell changes;
  - `ignoreDefaultVisibility` holds on a shared drive: a declaration and a year's folder are open to the drive's members only.

## What follows

- **A file stored without `ignoreDefaultVisibility` is open to everybody in the domain who has its link**, on this shared drive
  too. An app that stores files which are not for the whole domain has to send it.
- The names' sheet is a separate one with a formula of its own, and was not part of the trial.
- The web's three secrets of the old form stay on Fly until going back to the previous release is ruled out, since that release
  does not start without them ([\_deploy-to-fly.md](../_deploy-to-fly.md)).
- The old sheet and its script go once nobody waits in it (#1809).

## Turned down

- **Opening Žádosti's form first and redirecting the web later**: two forms would write to two places in between.
