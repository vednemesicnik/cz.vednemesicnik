# 0205. In a Doc that cannot be compared, an edit counts from the time Google gives to the reading before the PDF

- Date: 2026-12-24
- Issues: #1778, #1772, #1777, epic #1595

## Context

A final version keeps the moment after which a revision of its Doc counts as an edit (`doc_modified_at`). It was the Doc's
`modifiedTime` from just before the PDF, which Drive moves minutes late (log 0202). An edit made right before the marking is in
the PDF, but Drive lists it later with a time past that moment. A Doc without a content hash has nothing to overrule it, so the
article turned _Upraveno po schválení_ with nobody touching it, and its text never reached print. Accepting the last suggestion and
marking at once is the usual order, as an open suggestion blocks the marking (log 0200).

The issue proposed the moment the export started, for a Doc whose `revisionId` is the same on both sides of it.

## Outcome

- **A version without a hash keeps the later of two times**: the Doc's `modifiedTime`, and the time of the first reading of its
  content, before the PDF.
- **That time is Google's**, the `Date` header of the Docs API's answer. Drive dates revisions by the same clock. It is cut down to
  whole seconds, so it errs towards counting an edit that was in time, never towards hiding one.
- **An edit made while Google makes the PDF is after it and counts**, whether or not `revisionId` has moved by then.
- **A version with a hash keeps `modifiedTime`**: its content decides, and an earlier moment only makes the app look.
- **An answer without the header** leaves `modifiedTime`, as before.

## What follows

- **How Drive dates an edit it lists late is assumed, not measured**: by when it was made. If it is by when Drive wrote it down, the
  article still turns _Upraveno po schválení_ and this helps nothing.
  [real-drive-round-trip.md](../../apps/publikace/docs/real-drive-round-trip.md) § The print folder tries it.
- Versions already marked keep the moment they were marked with.
- The _Podklady_ sheet tells an older approved version in the folder from the last one. It called any text there the last.

## Turned down

- **The app's own clock**: running ahead of Google's, it would hide an edit made right after the marking.
- **A moment after the export, when `revisionId` did not move**: nobody measured how soon `revisionId` shows an edit, and a late one
  would hide an edit the PDF does not hold.
- **Keeping the `revisionId` and comparing it later**: a migration for a value Google promises for 24 hours only.
