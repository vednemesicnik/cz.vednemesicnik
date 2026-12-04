# 0110. Účty's applicant's pages survive a lost answer: a form key, an hour-long outcome, one shared wait

- Date: 2026-12-04
- Issues: #1238, #1174

## Context

The applicant's three buttons (_Pokračovat_, _Odeslat žádost_, _Poslat nový kód_) wait on the
mail service for up to 15 s, and the pages showed nothing meanwhile. A second tap on
_Pokračovat_ made a second unverified request with a second code, using two of the three codes
an address gets in an hour, and only the code of the answer the browser kept worked. A send whose
answer never came ended silently.

The right code clears the request's `form_token_hash`, and when a request from the address already
waits it deletes the row altogether (`apps/ucty/app/data/requests.server.ts`). After a lost answer
nothing on the server could lead the browser to its outcome: `/code` sent it to an empty form.

Design answered in `ab5f4mdl` (Účty canvas `10g`), the wording went through the copywriter.

## Outcome

- **The form carries a one-time key.** `/` draws 32 random bytes in a hidden field; the request
  stores only its SHA-256 (`requests.form_key_hash`), while it is unverified. A send with a key
  whose request still waits for its code gives that request the new cookie's token and leads to
  the code step: no second request, no code, no place under the limits. Any other key is a first
  send. A code the mail service refused is marked (`codes.send_failed_at`); one still
  on its way is not, so a repeat that arrives while the first send waits is told where the code
  went, not that it failed. Two sends with the same key that both miss the first's request store
  it once: the second finds it by its key, after it has taken its places under the limits, the
  one repeat that does.
- **The right code leaves its outcome for an hour.** `request_outcomes`, keyed by the hash of the
  token the browser holds, is written in the transaction that verifies the request or deletes it
  as a second one. `GET /code`, `POST /code` and `POST /code/resend` with that token lead to
  `/sent` (`10c` or `10d`); the hourly sweep deletes older rows. The notice to the administrator
  still goes once.
- **One wait over a scope.** `PendingSubmit` (`packages/ui`) locks everything under the nearest
  `data-pending-scope`: the typed fields, every other `PendingSubmit` (locked without a spinner),
  and the links marked `data-pending-lock` (no `href`, `aria-disabled`). Without a scope it locks
  its own form, as before.
- **A send without an answer is detected once, in `packages/ui`.** Publikace's
  `page-change-failures.ts` and `no-answer-callout/` moved there with no change in behaviour;
  `watchSendsWithoutAnswer` now names the address the failed send went to, so a page with two
  forms says the message of the one that failed (`no-answer-message/`).

## What follows

- A Remix app's public form that waits on another service takes the same three pieces: a form
  key where a repeat must not act twice, an outcome kept where the action clears what the browser
  holds, and `PendingSubmit` with `NoAnswerMessage`.
- Browsers without the Navigation API post natively and show their own error page on an outage;
  the key and the outcome protect them on the server, and nothing is drawn for them.
- See `apps/ucty/docs/architecture.md` § Data model and § Flows, `apps/ucty/docs/security.md`
  § Abuse of the public page.

## Turned down

- **Keeping `form_token_hash` on the verified request** to find it after a lost answer. It
  cannot answer `10d`, whose row is deleted, and it would keep a token alive past its step.
- **A "lose the answer" switch in the fake app.** Wrapping `fetch` in the browser shows the same
  failure without code in the app that exists only for a check.
