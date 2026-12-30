# 0250. The link up in the Remix apps is a step back when the page above is the one before

- Date: 2026-12-30
- Issues: #2062

## Context

`‹ Nastavení` on a page under Settings followed its address, so a long Settings page opened at its
top and not where somebody had left it. The browser's Back kept the place. Every Remix app draws the
same link, `ParentLink` of `packages/ui`. The web keeps a trail of history entries for its own links
up (log 0081), which turned down `history.back()` because it works only right after the list and is
no real link.

## Outcome

- `ParentLink` stays an `<a href>`. An island of the shared frame turns a plain click into a step
  back when the entry before this one is the link's address in the same document.
- Everywhere else it is followed: after a dialog, after a reload, on a page opened by its address,
  in a browser without the Navigation API.
- Only within one document, since there the runtime asks the server for the page again. A page of
  another document may come out of the browser's cache with what it said then.

## What follows

- A click on the link may be a traverse of the history. A form that asks about unsaved changes has
  to catch that too (#2067).
- After a dialog on the lower page the page above opens at its top, and a list left with a filter or
  on a later page opens bare where the link does not name them (Schůzky's past meetings, Publikace's
  overview). When that turns out to bother people, a trail like the web's is the way.

## Turned down

- **The web's trail.** It restores the address of a list left with a filter or on a later page. Most
  links up of the Remix apps name the whole address and miss only the place.
