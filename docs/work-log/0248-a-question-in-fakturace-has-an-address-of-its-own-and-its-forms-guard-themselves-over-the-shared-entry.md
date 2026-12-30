# 0248. A question in Fakturace has an address of its own, and its forms guard themselves over the shared entry

- Date: 2026-12-30
- Issues: #2061, #1954

## Context

Fakturace came with a browser entry of its own. It fetched a question (_Označit zaplacenou_, _Smazat_)
by script and opened it over the page without changing the address, held a page change back to ask
about an unsaved edit, and drew its own wait and messages. The other Remix apps start one entry from
`packages/ui` ([0217](0217-the-remix-apps-share-one-browser-entry-and-a-first-versions-gate-stands-outside-the-error-pages.md))
and give every dialog an address. With two entries a page change that failed after the sign-in ended
said nothing in Fakturace, since only the shared one has that sentence.

## Outcome

- Fakturace starts the shared entry and has none of its own.
- A question is a page at the act's own address: `GET` draws it, `POST` answers it, and a refused
  form is drawn there again. `from` in the address names the page it was asked over, and the answer
  leads back there. Only an address among the invoices or the
  customers is taken, anything else is ignored.
- What must happen before a page is left belongs to the form that needs it. The unsaved edit of an
  issued invoice asks through a `navigate` listener of its island, in the capture phase, so it runs
  before the runtime's own whichever of them registered first.

## What follows

- A later part of #1954 draws the same addresses as dialogs over the page. The addresses and the
  refusals stay as they are. `from` holds a whole path until then; the drawing (`10a`) names the place
  and its filter instead, as Publikace does.
- Another app whose form has to ask before leaving needs no hook in the shared entry: the island's
  listener is enough. A second one moves it into `packages/ui`.
- How it works today is in
  [apps/fakturace/docs/architecture.md](../../apps/fakturace/docs/architecture.md#the-stack-and-where-it-runs).

## Turned down

- **A hook in the shared entry for the question on leaving.** It would change what every app runs for
  the sake of one form.
- **Keeping the questions without an address**, as the canvas first drew them. Such a question cannot
  be reloaded, linked or closed by Back, and with the script gone it needs a second way of working.
