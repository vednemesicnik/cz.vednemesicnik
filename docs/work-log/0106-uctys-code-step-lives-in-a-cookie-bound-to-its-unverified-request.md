# 0106. Účty's code step lives in a cookie bound to its unverified request

- Date: 2026-12-02
- Issues: #1178, #1174
- Later: 0113, 0156

## Context

Účty's public page (`10a`–`10e`) has no session: only `/admin` has one (log 0104). Issue #1178
asked for _a token bound to its unverified request instead of a session's_, while the canvas
(`10b`) draws the code step and the outcome as their own addresses, `/code` and `/sent`. A
token that rides only in a hidden field does not survive a reload, and a phone often discards the
tab while the applicant reads the code in the mail app.

The plan read the client's IP behind Cloudflare, as the web does (log 0058). Účty's DNS record is
not proxied by Cloudflare ([apps/ucty/docs/architecture.md](../../apps/ucty/docs/architecture.md)
§ The stack), so `Fly-Client-IP` is already the applicant.

Účty needed the estate's signed envelope and the Mailer client, which only Publikace had.

The suite found that two transactions at once fail on the app's one SQLite connection: the
second `BEGIN`, while the first waits on an `await`, fails with _cannot start a transaction
within a transaction_.

## Outcome

- **A signed cookie, `ucty_request`, holds the applicant's place**, as the membership
  application's does (log 0057). While the code is awaited it holds a random token for 24 hours,
  and the unverified request stores only the token's SHA-256. Once the right code is entered, it
  holds the address and the outcome for one hour instead. It is `HttpOnly`, `SameSite=Lax` and
  `Secure` in production. It is no session.
- **`cop()` guards every POST** against a form from another site, by `Sec-Fetch-Site`, else by
  `Origin`. `/admin` keeps its session's CSRF token as well.
- **The forms-per-IP limit counts `Fly-Client-IP`**. Outside production it falls back to
  `X-Forwarded-For`, then `local`. In production a request without the header counts as
  `unknown`.
- **The way back's button text lives in code** (`app/domain/entry-sources.ts`, `schuzky` →
  _Zpět do Schůzek_), because a Czech name has to be declined by hand. `ENTRY_SOURCES` gives only
  the key and the URL. A key without text refuses the deployment.
- **The signed envelope and the Mailer client moved into the kit**
  (`packages/server-kit/signed-envelope.server.ts`, `packages/server-kit/mail/`). Publikace
  imports them from there. What each e-mail says stays in its app.
- **Účty runs one transaction at a time.** Every transaction, and every count that decides a
  write, goes through `oneAtATime`, one promise chain for the process.

## What follows

- The form answers the same way whether a request from the address waits or not. The cookie
  binds the code step to one browser, so the code helps nobody but its recipient.
- If Účty is ever proxied by Cloudflare, `Fly-Client-IP` becomes the edge's address. The web's
  zone-secret check (log 0058) then has to come here too.
- A new app that links to Účty gets its text in `ENTRY_SOURCE_LABELS` in the same PR as its
  `ENTRY_SOURCES` entry.
- Publikace runs its transactions on one connection without such a queue. It has had no report
  of the failure, since its writes come from a few signed-in editors.
- The current state is in [apps/ucty/docs/security.md](../../apps/ucty/docs/security.md)
  § Signing in, and who sees what, and § Abuse of the public page.

## Turned down

- **A token in a hidden field only.** It is lost on a reload or a discarded tab, and `/code`
  could not be an address of its own.
- **A session for the applicant.** It would be a row per visitor and a cookie on every public
  page, to hold what one signed cookie holds.
- **`CLOUDFLARE_ORIGIN_SECRET` and `CF-Connecting-IP`** as the web reads them. Účty is not behind
  Cloudflare, so the variable would guard nothing.
- **A copy of the envelope and the Mailer in Účty.** Two copies of a signing scheme drift apart.
