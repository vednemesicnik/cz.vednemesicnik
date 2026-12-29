# 0227. Settings says which group is no longer known and waits for the service only where it must

- Date: 2026-12-27
- Issues: #1874, part of #1868
- Later: 0233

## Context

A Google group works in an app only while `SCRIPT__Auth__Group_Membership` has it in its
`allowedGroups`. Portál, Úkoly and Žádosti said under a group's row when it stopped, Publikace and
Schůzky did not. The step to take was worded one way at the field and another under the row, and how
soon a change shows was written three ways.

## Outcome

- **Every app's Settings says it under the group.** A service that does not answer says nothing
  about any group.
- **Settings never starts waiting for the service for the sake of the note.** Portál, Úkoly and Žádosti
  know the answer before they draw, since the same kept answers decide who sees what. Publikace and
  Schůzky have none at hand, so they draw the note hidden and ask once the page stands, by one island
  (`UnknownGroupsCheck`) and one answer of the server kit (`answerUnknownGroups()`). They ask the service
  itself, so the note goes on the first load after the group is allowed again.
- **The step has one wording, `unknownGroupMessage()` of the server kit**, at the field and under the
  row. An app adds only what it means there. The proofreaders' address of Publikace may be one
  account's, so its sentence starts with a condition.
- **How soon a change shows is written _do 10 minut_ everywhere.**

## What follows

- In Publikace and Schůzky the note comes a moment after the page and moves the rows under it. That
  happens only for a group that has really stopped working, and without the browser's script it
  does not show.
- A row with a hidden `AccessNote` does not wrap: the shared row wraps only for a note that shows.
- An app that starts to need the answers for its own pages can draw the note from them and drop the
  island.

## Turned down

- **The island in all five apps**: three would gain a script and a moving page for what they already
  know.
- **Kept answers in all five**: Publikace and Schůzky would wait for the service before the page, about
  1.5 seconds and up to 5 when it is down, which #1120 took out of Publikace.
- **The last known state without waiting**: after the group is allowed again the note would be wrong
  for one more load.
