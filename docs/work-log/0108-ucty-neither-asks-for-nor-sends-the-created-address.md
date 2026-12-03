# 0108. Účty neither asks for nor sends the created address

- Date: 2026-12-03
- Issues: #1222, #1212

## Context

Since #1212, _Označit jako založené_ (`20d`) asked the administrator for the address created in
Google's Admin console, checked its shape and domain, stored it in `requests.created_address`,
showed it on the decided request and sent it in _Účet je založený_ (`11c`). The administrator
creates the user by hand and has Google send the sign-in details to the contact address
(`apps/ucty/docs/product.md`, decision 3), so the app was repeating what Google sends, from a
field it cannot check against Google: a typo there went to the applicant as the address.

The administrator decided on 3 Dec 2026 to stop sending the address. Nobody has checked that
Google's e-mail with the sign-in details carries the address.

## Outcome

- **The app neither asks for nor sends the created address.** Marking done is a confirmation with
  no field; `11c` says that the account is created, that the sign-in details come in a separate
  e-mail from Google, and to answer it if the address is missing. The answer goes to
  `ADMIN_EMAIL`.
- **No text claims what Google's e-mail holds**, since nobody verified it. The copy thread that
  settled the wording rests on that (`apps/ucty/docs/copy-context.md`).
- **`requests.created_address` stays, unused.** A migration only expands; dropping the column is
  a contract step of its own. Rows decided before this keep their value and no screen shows it.

## What follows

- Once someone has checked what Google's e-mail carries, the sentence about a missing address in
  `11c` may go; the app still does not take the address back.
- A feature that needs the created address (the status API answering with it, say) reads it from
  Google, never from a field the administrator types: `/review-idea` first.

## Turned down

- **Keeping the field as a record only**, neither shown nor sent. Nothing would read it, and a
  typed address can be wrong where the Admin console's cannot.
