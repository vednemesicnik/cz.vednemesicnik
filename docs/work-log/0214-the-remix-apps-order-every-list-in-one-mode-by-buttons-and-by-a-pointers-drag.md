# 0214. The Remix apps order every list in one mode, by buttons and by a pointer's drag

- Date: 2026-12-26
- Issues: #1532, #1708

## Context

Portál's links and sections were ordered by _Výš_ and _Níž_ alone; its drawing (`15c`) called a drag
one tool too many for a few links. #1532 asked for the web's `ReorderableList`
(`apps/web/app/components/reorderable-list/`) to be ported, with a row lifted and moved from the
keyboard. By the time it was built, Publikace had ordered the newsroom's roles by dragging for three
days (#1708, `17b`), on an island of its own in `packages/ui` that sends the same form as the buttons.

## Outcome

- **One order mode for every list whose order somebody decides**, in Publikace and in Portál, its
  links and its sections alike: a grip, the item's place, its name with a line under it, _Výš_ and
  _Níž_. Every move is saved at once, and one made on an order that changed meanwhile is refused (log 0162).
- **A drag is for a pointer alone.** The two buttons do everything it does, from the keyboard, with a
  screen reader and without JavaScript, so the grip takes no focus and a screen reader does not hear it.
- **The packages hold the whole mode**: `OrderingItems` in `packages/ui` draws it and
  `order.server.ts` in `packages/server-kit` reads the move, works out the order, and tells the next
  page where focus lands and what a screen reader hears. An app keeps who may move what, its
  addresses and its sentence for a refusal.

## What follows

Another list to be ordered hands `OrderingItems` its items and answers the move with `backToOrder()`;
it draws no buttons or grip of its own. The page around the list says where focus goes when the mode
ends under the person: to _Hotovo_ when the item is gone, and when one item is left to the heading in
Portál, whose rows take no focus, and to the role's row in Publikace. The web's `ReorderableList` stays the web's. A list too long
for a step at a time from the keyboard would be a reason to add a way to say the place.
The current state is in `apps/portal/docs/architecture.md` § What it keeps.

## Turned down

- **Lifting a row from the keyboard**, as #1532 asked and the web does: one more stop in every row
  that adds nothing to the two buttons, and two ways to do one thing in neighbouring apps.
- **Dragging Portál's links but not its sections**: two order modes in one app.
- **Porting the web's component**: a second drag beside the one in `packages/ui`.
