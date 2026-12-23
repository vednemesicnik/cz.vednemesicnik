# 0196. The print folder is filled in Publikace every hour, and Drive makes the copies

- Date: 2026-12-23
- Issues: #1598, epic #1595

## Context

`SCRIPT__Publication__Print_Handoff` filled the print folders every six hours: the app said what
belongs there, the script copied it and reported. The issue moved the job as it was and took two things for granted
that no longer held. Since 2 September 2026 Drive can copy a Doc without its comments
(`files.copy` with `copyComments`), and the .docx export, by which the script meant to drop the suggestions,
keeps them as tracked changes and turns them into suggestions again.

## Outcome

- **The job is the app's, every hour at half past**, not every six. The consents are read every thirty
  minutes, so this job was what the graphic designer waited for. At half past it meets neither digest, and each
  job's measurement stays its own.
- **Drive copies everything.** A text comes through the process only when a new version has to replace the
  designer's in place, since nothing but an upload keeps the link. It is exported from the clean copy,
  never from the authors' Doc.
- **The copy waits under a tag of its own** until the Doc is seen not to have changed meanwhile. A
  text the designer can open is therefore always an approved one.
- **Files are found by the script's tags**, so the move needs no migration and no gate. What the script had
  copied without reporting is taken over too.
- **A number of a picture is given once**, also when the run that gave it died: the highest is read from the
  folder beside the database. The script could give one number to two pictures.
- **One write an issue, after its sheet.** Nothing is claimed. `print_handoffs.claim_key` and `claimed_at` stay
  until the release is proven, and the app only reads the second: an issue the script took less than ten minutes
  ago waits, or both would copy it at once during the deploy.

## What follows

- Whether a copy without comments also leaves out the suggestions is checked by hand before the release
  ([real-drive-round-trip.md](../../apps/publikace/docs/real-drive-round-trip.md) § The print folder). If it does
  not, the designer sees what the script gave them, not worse.
- The script, its trigger and its variables retire by hand once the release is proven, with the two
  columns and the ten minutes' wait.
- The current state is in [architecture.md](../../apps/publikace/docs/architecture.md)
  § Background work.

## Turned down

- **Every three hours**: it would meet the comment digest every time.
- **A run right after a consent**: more to go wrong, and against an hour it gains next to nothing.
- **A new copy for each version**: the designer's link, placed in their work already, would change.
- **Streaming the .docx from Google to Google**: the designer's text must not be overwritten before the whole of the
  new one is here, and 10 MB is little.
