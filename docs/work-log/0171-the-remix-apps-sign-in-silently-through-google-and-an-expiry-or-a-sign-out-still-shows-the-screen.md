# 0171. The Remix apps sign in silently through Google, and an expiry or a sign-out still shows the screen

- Date: 2026-12-19
- Issues: #1192

## Context

Each Remix app (Publikace, Účty, Schůzky, Portál) has its own Internal OAuth client, its own
host-only session and its own checks, and nothing is shared across the subdomains
([apps/portal/docs/architecture.md](../../apps/portal/docs/architecture.md#sign-in-and-groups)).
Moving from Portál to another app therefore cost the app's sign-in screen and a click in Google's
account chooser (`prompt=select_account`). An OIDC request with `prompt=none` returns a code
without any interaction when Google holds exactly one session that may answer, so the click can
go without sharing anything. The flow lives in the kit since log 0161, so one change serves all
four apps.

## Outcome

**A request that needs a sign-in and has none goes to Google first, silently.** The kit's
`createSignInRedirect()` (and Publikace's own `signInRedirect`) sends it to the app's Google start
with `?silent=1`; the controller asks with `prompt=none` and `hd`, through the same client, and
the code that comes back passes the same checks and the app's `decide` as a chosen sign-in.

**Every attempt that lets nobody in ends quietly** on `<signInPath>?redirectTo=…`, as if the app
had sent the person there: Google's four answers that only ask for a choice
(`login_required`, `interaction_required`, `account_selection_required`, `consent_required`), the
app's own refusal (without its `refuse` or `record`), and any other failure, which alone writes
the usual log line.

**An expiry is said before anything is renewed.** A session lasts 7 days, fixed, in every app's
`docs/security.md`, so the request that finds the sign-in expired goes to the screen with
`expired`, as a lost access in Publikace goes there with its message. The marker that tells it is
forgotten once it has been told, so a later request without a session (another tab, a reload)
may sign in silently: the expiry was said, and the screen would only ask for the same account
again.

**One cookie stops the attempt, `<prefix>_choose_account`.** A sign-out sets it for the session's
lifetime, 7 days, so that leaving does not sign the person straight back in; a silent attempt sets
it for 10 minutes, so that a failed one is not retried in a loop; any sign-in that succeeds forgets
it. While it lasts, a silent start goes to the screen and only a chosen sign-in gets in.

## What follows

- The real check is only possible in production, with the apps' Internal clients: one domain
  account in the browser passes silently, two fall back to the screen. Nothing in Google Cloud
  changes, since the redirect URIs and the client are the same.
- A meeting page of Schůzky for a visitor without a session stays a choice between signing in and
  voting as a guest; it is not a refusal, so no silent attempt is made there.
- A reason to revisit: Google changing what `prompt=none` returns with several accounts, or a wish
  to renew an expired session silently, which would change the fixed 7 days of every app.

## Turned down

- **A session cookie on `.vednemesicnik.cz`.** It would reach the web and every app, and a leak of
  one would be a leak of all.
- **Renewing an expired session silently on the request that finds it.** The screen that says
  the session expired would never show.
- **No silent attempt at all after an expiry**, by setting the choose-account marker with the
  expiry as a sign-out does. A person who has been told and comes back would click through the
  same account for nothing; it is one line in `createSignInRedirect()` and one in Publikace's `signInRedirect()` if that changes.
- **A sign-out marker of a few minutes**, as the issue first put it. The next visit after it would
  sign a person who had just left straight back in; the marker lasts until a chosen sign-in, at
  most a week.
- **An error message after a failed attempt.** The person did nothing wrong; the screen they would
  have seen anyway is the right answer.
- **`login_hint`.** No app knows the address before the sign-in, so a browser with several accounts
  falls back to the chooser.
