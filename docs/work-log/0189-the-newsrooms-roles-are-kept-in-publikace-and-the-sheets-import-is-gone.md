# 0189. The newsroom's roles are kept in Publikace, and the sheet's import is gone

- Date: 2026-12-22
- Issues: #1676, #1706, #1707, #1588

## Context

The roster (0181) took its roles from the sheet's list `Role`, and only an import could change one.
Once the roles have a page of their own, another import would set the heading and the place of every
role back to what the sheet says. By then nothing needed it any more: everybody from the sheet is on
the roster, and people come through Žádosti (0187), the proposals (0184) and by hand.

## Outcome

- **An administrator keeps the roles in Publikace**: their names, their headings on the web and their
  order. The sheet's list `Role` decides nothing any more.
- **The import is removed whole**, the part for people with the part for roles.
- **A role is its row's ID, so a rename keeps its people.** The one filled in for
  whoever sent an article carries a mark, `is_preselected_for_articles`, which a rename keeps and a
  removal ends. While no role has it, the next one named _Redaktorka/redaktor_ takes it.
- **A role somebody has is never removed**, in the newsroom or outside it. The page names the people,
  and an editor-in-chief gives them another role first.
- **A removed role leaves the record of accepted enrolments too.** An acceptance sent again is answered
  without it; who was accepted stays.
- **An edit is checked against the name and the heading its form showed**, not against a time of the
  last change, since a role has nothing else to change.

## What follows

- The development data writes its people and roles itself (`seed-roster.server.ts`).
- `roster_removals` stays. The web learns from it who was erased, and never needed the import for that.
- While the sheet exists, an erasure has to reach it by hand
  ([security.md](../../apps/publikace/docs/security.md#personal-data)). The yearly question (#1591)
  still reads its list `Kontakty`.
- Where the roles are kept today is in
  [product.md](../../apps/publikace/docs/product.md) and
  [architecture.md](../../apps/publikace/docs/architecture.md).

## Turned down

- **An import that leaves the roles alone.** It would carry over nobody new and stay a second way to
  the roster to keep, explain and secure.
- **Moving people to another role when theirs is removed.** Who does what is a decision about each
  person, not a step of tidying a list.
- **A heading of its own for every role.** The web already puts more roles under one, and the newsroom
  may want that.
