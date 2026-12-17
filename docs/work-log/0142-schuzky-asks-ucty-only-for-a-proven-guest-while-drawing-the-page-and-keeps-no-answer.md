# 0142. Schůzky asks Účty only for a proven guest, while drawing the page, and keeps no answer

- Date: 2026-12-13
- Issues: #1359, #1233

## Context

A guest of a meeting is pointed to Účty to ask for an account, and while their request waits there,
the page says since when in place of the nudge. Účty answers a signed call about one address
(#1233). It is the first time one of the repository's apps calls another while a person waits for a
page, so when to ask, about whom and what a silent app costs had to be settled.

## Outcome

- **About whom.** Only a guest whose personal link proves the address, and only where the answer
  would show. Never an address typed into the open link's form: the page would tell anybody whose
  request waits. Nor when somebody is signed in, who has an account already.
- **When.** On the server, while the page is drawn, with 500 ms for the answer. After any failure the
  page has the nudge, unless it was put away, and the process asks nobody for 60 seconds.
- **Nothing is kept.** The next visit asks again.
- **A request that waits wins over _Teď ne_**, which puts away the nudge and not the state of the
  request, as Schůzky's design decided. So Účty is asked after it too.
- **_Teď ne_ is an island** that hides the nudge and writes in the background, and Účty opens in a new
  tab. Either way a vote made and not sent stays in the form.

## What follows

- The secret is shared by two apps, as `UCTY_STATUS_SECRET` here and `STATUS_SECRET_SCHUZKY` in Účty,
  and is rotated in both at once.
- The pause is the process's memory, like the free/busy one (log 0140). It holds while the app runs
  in one process.
- The nudge promises later meetings only: an account takes over no meeting the guest is already in
  (`15d`, after the first version).
- Účty's way back to Schůzky ends at a sign-in a guest cannot use; that is #1424.
- The current state is in [architecture.md](../../apps/schuzky/docs/architecture.md) § Účty, the
  account app, [product.md](../../apps/schuzky/docs/product.md) § The account on the domain and
  [security.md](../../apps/schuzky/docs/security.md) § Guests and their links.

## Turned down

- **Asking from the browser after the page stands.** The block would change under the reader, and the
  app would need an endpoint that tells the state of a request.
- **Remembering the answer.** It would save one short call at the price of a state that is out of date
  right after the guest has sent the request, which is when they come back to look.
- **A plain form for _Teď ne_.** The runtime keeps what is typed only in a browser with the Navigation
  API; elsewhere the page loads again and the choices are gone.
