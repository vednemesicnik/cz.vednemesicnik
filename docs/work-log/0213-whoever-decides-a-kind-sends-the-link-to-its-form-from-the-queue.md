# 0213. Whoever decides a kind sends the link to its form from the queue

- Date: 2026-12-25
- Issues: #1824, #1826

## Context

Whoever decides requests in Žádosti talks to the people who should send one, and had to remember the
form's address or copy it out of the manual, which prints two of the four. No page of the web links to
the application for membership on purpose, so a person gets there only when somebody sends them the
address.

## Outcome

- **The link is a button in the header of each kind's queue** (`24a`), with every filter and when nothing
  waits. It copies the whole address, `APP_ORIGIN` and the kind's `formPath`; on a phone _Sdílet_ stands
  beside it. The address itself shows only when the clipboard refuses or there is no script (`24b`).
- **Whoever sees a queue has its link, and nobody else.** The link follows the rule of the queues
  ([0175](0175-zadosti-decides-each-kind-of-request-by-its-google-group-and-one-function-says-who-sees-which-queue.md))
  and needs none of its own.
- **The address is permanent, the same for everybody, and nothing is recorded** about copying or sharing it.

## What follows

- A new kind of request names its `formPath` and `shareSentence` in `app/domain/request-kinds.ts`, and its
  queue has the link with them.
- The header with the button is `CopyLinkHeader` in `packages/ui`, for another list people come to for a
  permanent public link. A link that is turned off, renewed or counted is something else: Schůzky's open
  link and Publikace's newsroom link keep blocks of their own.
- The state is described in [product.md](../../apps/zadosti/docs/product.md) § People.

## Turned down

- **A framed block with the address under the list**: the link is often the first thing a person comes
  for, and it would sink under a growing list.
- **A dialog or a „⋯“ menu**: one more step to a single action that has nothing to set.
- **Settings**: only the administrator sees them, and they may not decide the kind.
- **Portál**: it shows what waits for a person, and the link belongs to the queue it leads to.
- **Counting who used the link**: the forms are public, and the count would answer no question anybody has.
