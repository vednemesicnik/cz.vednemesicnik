# 0251. One question of a few fixed answers is a state filter, and every other filter is a menu

- Date: 2026-12-31
- Issues: #2065

## Context

The list of invoices offered its years as a row of links, one more every January. After ten years the
row is longer than the filter of states under it, and it shows what nobody is looking for. The Remix
apps had one control for filtering a list, `StateFilter`, a row of answers with their counts. The
web's administration has another, a button for each question that opens its answers. Lists that are
filtered by more than one question are to come.

## Outcome

- **`StateFilter`** is for the first question of a list whose answers are fixed and five at most,
  such as the state. All of them are in sight, one click away.
- **`FilterMenu`** is for answers that grow with the data, such as a year or a customer, and for every
  further question. It is a button that says its answer, _Rok: 2026_, and it takes the look of the
  web's filter button.
- Both stand in a `FilterBar`, after the search.
- The lists of the other Remix apps ask one question of a few answers, so they stay as they are.
  Úkoly's board keeps its _Řešitelé_ too, the pick of people at the end of its `StateFilter`
  (log 0220): it is one more answer to the same question, whose tasks. A new list that needs a pick of
  several values gives it a `FilterMenu`.

## What follows

- `packages/ui` draws the shape where exactly one answer holds. The design system draws the others
  too: several answers at once, a search among them, an empty answer and _Zrušit filtry_. The first
  list that needs one ports it.
- The year stands over the totals and the search, since both follow it.

## Turned down

- **A native `<select>`.** It needs a button to work without a script, and it would be the only filter
  that looks like a field.
- **One button _Filtry_ with a panel of all questions**, which hides what the list is narrowed by.
- **Menus in place of every `StateFilter`**: one click more to the answers people switch between all day.
