# 0156. Účty leads nobody back, and `from` only names the app

- Date: 2026-12-16
- Issues: #1424, #1359

## Context

Log 0106 gave Účty a way back. The deployment's `ENTRY_SOURCES` held each app that may send a person to `/?from=<key>`, with the URL to lead back to (`schuzky=https://schuzky…`). The code held the button's words, _Zpět do Schůzek_. The form showed a link back, and the page after the code showed a button.

The only app that links to Účty is Schůzky, and the only people it sends are guests without an account on the domain. Two facts made the way back useless for them. Schůzky's `/` is a Google sign-in, which a guest cannot pass. Their meeting opens only through the personal link in the invitation, and Účty does not hold that link's key and must not. Schůzky went live on 15 Dec 2026, so guests would meet this.

On 13 Dec 2026 (#1359, design answer `loxmhlk4`) Schůzky started opening Účty in a new tab, so the meeting stays open in the original tab. Schůzky's canvas `15e` decided what follows for Účty: no link back above the form, and a sentence in place of the button.

## Outcome

Nothing in Účty links to the app a person came from. `from` only says which app sent the person. For a person Schůzky sent, the page after the code (`10c`, `10d`) says how to get back. They return to the meeting still open in the original tab, or through the newest personal link Schůzky e-mailed them (copy thread `ewr8qlyv`). The newest, because a guest who asked for a new link has voided the one in the invitation.

The apps Účty accepts in `from`, with what it says of each, are the keys of `ENTRY_SOURCES` in `apps/ucty/app/domain/entry-sources.ts`:

- `origin` is _Ze Schůzek_, shown to the administrator on the request and in the notice;
- `returnHint` is the sentence for the applicant.

An unknown value is ignored, so it is neither shown nor stored. The deployment variable `ENTRY_SOURCES` is gone. A `UCTY_ENTRY_SOURCES` secret left in production is unread, and `fly secrets unset UCTY_ENTRY_SOURCES` removes it.

## What follows

- A new app that links to Účty gets its key, its `origin` and, if it has one, its own `returnHint` in `entry-sources.ts`, in the same PR. No deployment change is needed.
- A way back would need Účty to know where to send the person. For Schůzky that means the meeting's key, which must not reach Účty. It could come back for an app whose `/` a person can actually pass.
- [apps/ucty/docs/product.md](../../apps/ucty/docs/product.md) § Rules every screen follows and [apps/ucty/docs/security.md](../../apps/ucty/docs/security.md) describe the current state.

## Turned down

- **Keeping `ENTRY_SOURCES` as `key=url` and not reading the URL.** That is a variable that claims something the app no longer does.
- **Keeping `ENTRY_SOURCES` as a list of bare keys,** to switch an app off per deployment. Switching Schůzky off would only cost the administrator their _Ze Schůzek_, so there is nothing worth a switch.
- **Leading back to Schůzky's sign-in page,** which says to use the personal link. That page is a detour to a sentence the sent page can say itself.
