# 0183. The web's authors follow the roster by its ID, and meet it by name once

- Date: 2026-12-22
- Issues: #1653, #1589, #1588

## Context

The roster lives in Publikace (0181), and the web is to show the newsroom out of its own database.
#1589 asked that a person be known by the roster's ID and never by the name. The web's present
authors have no such ID, so a sync that never looked at a name would have made a second author of
everybody who has ever written.

## Outcome

- **The web asks, and keeps a copy.** A signed `POST /api/v1/web/roster` a minute after the start and
  every 30 minutes, the whole roster in one answer, written in one transaction. No page asks Publikace.
- **Each field has one owner.** The roster has the name, the state and the newsroom roles. The web has
  the bio, the photo and the author role, which is a permission and never comes from the roster.
- **The name ties an author to a person only while the author has no ID**, and only when one such
  author and one person have it. The ID alone decides from then on.
- **The rule by name stays on, it is not a one-off.** Whom the names missed is mended by renaming the
  right author on the web: the next run ties it, and the empty author made meanwhile gives way. No
  screen for matching is needed.
- **Missing is not erased.** Publikace names the erased IDs. Whoever is gone from the answer without
  being named is left alone and reported, so an older database restored behind Publikace deletes
  nobody.
- **An answer without people is refused**, as a malformed one is.

## What follows

- A namesake who never was in the newsroom, a guest with the same name, would be tied by mistake. It
  gives nobody any right, but the newsroom would show with a stranger's bio. The log names every tie by
  its IDs.
- An author on the roster cannot be renamed or deleted on the web; a change there would last until the
  next run.
- The API's answer is a contract of two applications released together. A new field may be added; one
  is never renamed in place.
- What the web does with an author is in
  [_author-roles-and-permissions.md](../../apps/web/docs/_author-roles-and-permissions.md#the-newsrooms-roster).

## Turned down

- **A screen where an administrator confirms each pair.** Safer against namesakes, but another screen
  for a single use.
- **Matching by name in the first run only.** An incomplete import would have used it up.
- **Publikace pushing each change to the web.** It would need a queue and retries, and the web would
  still have to compare the whole after an outage.
- **Reading Publikace's database file**, which lies on the same volume. Two applications would share a
  schema, and the addresses would be within the web's reach.
