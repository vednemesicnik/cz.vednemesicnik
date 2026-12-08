# 0121. Účty's public form answers a bot as it answers a person, and does nothing

- Date: 2026-12-08
- Issues: #1306

## Context

Účty's form at `/` needs no sign-in, and every send that passes the field checks e-mails a code.
The limits (10 forms per IP address and 3 codes per address an hour, `PUBLIC_MAIL_PER_DAY` for
the whole app) cannot tell a bot from a person: a bot spread over many addresses could spend the
day's cap and leave real applicants with no code. The web guards its public forms with a
hand-written honeypot (`apps/web/app/utils/honeypot.server.ts`), not `remix-utils` as the issue
said: a field left empty, an HMAC-signed timestamp, 500 ms, and `400 Invalid form.` when either
fails. Účty, on Remix 3, had nothing of the kind.

## Outcome

**The form carries a honeypot, checked before anything else in `create`**
(`apps/ucty/app/actions/request/form-stamp.server.ts`):

- a text field `fax` inside `<div hidden>`: not drawn, so it is out of the accessibility tree, the
  tab order and every autofill, and nobody can fill it by hand;
- `drawnAt`, the instant the form was drawn and its HMAC-SHA256, keyed with `SESSION_SECRET`'s
  newest value under the purpose `ucty-form-drawn:`, and verified with any of them;
- a send with the field filled, with no valid stamp, or under 1 s after the form was drawn gets a
  sent form's answer, `303 → /code` with a fresh `ucty_request` cookie whose token matches no
  request. Nothing is counted or stored and no e-mail goes, and `/code` leads back to `/`, as for
  a request that is gone. The first answer is a person's; a bot that follows it, or times it, can
  still tell, and making the code step a decoy too would mean storing something per bot.

[apps/ucty/docs/security.md](../../apps/ucty/docs/security.md) § Abuse of the public page says
what it guards and what it does not.

## What follows

- It stops a bot that fills every field or posts at once. A bot written for this form gets past
  it, and the limits and the daily cap stay the defence.
- A person who trips it is dropped silently, and the decoy cookie replaces their place in the
  flow. 1 s keeps that out of reach of a person, autofill included. A form drawn before a deploy
  that introduced the stamp has none and is dropped the same way; nothing more is done about it.
- A caught send leaves no trace, so a person caught is known only from a report of a form that
  led back to itself. Revisit then (lower the time), or when the cap is spent
  despite it (the next step is a challenge the person answers, not a longer wait).
- The mechanism stays in Účty. When Publikace's link pages or Schůzky need it, it moves into
  `packages/server-kit` in the change that needs it.

## Turned down

- **The web's `400`.** It tells every bot at once that it was caught; the issue asks that it learn
  nothing, and a sent form's answer tells only a bot that follows it.
- **A field moved off screen instead of `hidden`.** It catches a bot that reads CSS, but a screen
  reader, the tab order and a password manager may reach it, and a person who fills it is lost.
- **A secret of its own.** The session's secrets already sign `ucty_request` and rotate; the
  purpose prefix keeps the two apart.
- **A maximum age for the stamp.** A form left open overnight is still a person's.
