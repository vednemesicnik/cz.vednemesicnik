# 0126. Schůzky counts its mailer limits from notices written with the meeting

- Date: 2026-12-09
- Issues: #1350

## Context

Creating a meeting (#1350) is the first time Schůzky sends e-mail on an organiser's behalf to any
address, which `apps/schuzky/docs/security.md` § The app as a mailer bounds: 60 invitees a
meeting, 10 meetings and 300 app e-mails per organiser a day. The issue listed only the first two,
but ten meetings of 59 invitations each already cross 300. The mail line itself (#1302) and the
directory (#1300) do not exist yet; the app calls both through interfaces of its own with fakes
(log 0124).

## Outcome

- **Every e-mail the app asks for is a row in `notices`**, written in the same transaction as the
  meeting, its slots and its invitees, `pending` until the call answers and then `sent` or
  `failed`. The transaction counts the organiser's meetings and notices since the start of the day
  in Prague before it inserts anything, so two saves sent at once cannot both slip under a cap. The
  rows are also the record of an invitation that failed.
- **Invitations go after the transaction commits**, one by one; a failed one never undoes the
  meeting, and the toast says how many did not leave. A form sent twice carries the same
  submission key and lands on the meeting the first send saved.
- **The groups a meeting may invite are a table of their own** (`invitable_groups`), enforced by
  the meetings from now on — the search offers no other group and a save refuses one whatever the
  form sent — while Settings only picks them, in #1300. The fake app and the suite seed it.
- **A guest link stores no expiry.** It is derived from the meeting when the link is opened
  (#1352), so a confirmation, a cancellation or moved dates change it with nothing to keep in
  step. The request log writes the link as `/m/{key}/i/…` from now on, before the route exists.
- **The places the canvas does not word went through the copywriter** (thread `pstomi96`): a
  missing or past deadline, _Jiná_ out of 15–480 minutes, a place over 120 characters, an
  incomplete date row (its error under the field that is empty), an invalid address, the 300-e-mail
  callout (it counts every e-mail, not only invitations), a group refused or unknown at save, the
  directory down at save with a group chosen (one callout over the form, not a second over the
  field), the toasts for a failed invitation (what failed first) and for one recipient, and the
  not-invited card's heading and button. The guest sentences stay as drawn: they are true once the
  app is released, with the guest link (#1352). The note under _Založit a pozvat_ is drawn
  wording, so `12a` took the copywriter's sentence first (`2zq45fyb`).
- **The length offers 0,5 h** beside 1 h, 1,5 h and 2 h, asked for in review on 9 Dec 2026 and
  drawn in `12a` (`2zq45fyb`); the form still preselects 1 h.

## What follows

#1302 gets its limits counted already: the meeting notice script checks them a second time, and
moving the sends off the request is its call if the real line is slow. #1300 adds the picker over
the existing table. #1360's retention deletes notices with their meeting (`ON DELETE CASCADE`).
`apps/schuzky/docs/architecture.md` § Data model and § Creating a meeting, and `security.md`
§ The app as a mailer, describe the current state.

## Turned down

- **Checking the caps before the transaction**: two saves in flight would both pass.
- **A stored `expires_at` on the guest link**: three later events move it, and each would have to
  remember to.
- **Leaving the allow-list to #1300**: the search would offer every group the account can see until
  then, and `security.md` § Directory has the app filter before anything is returned.
