# 0204. When a Doc cannot be compared, its copy waits before print, not the Doc

- Date: 2026-12-24
- Issues: #1777, #1772, epic #1595

## Context

The print run took Drive's `modifiedTime` for the word on whether a Doc changed, before its copy and after it. Drive moves it
minutes late: in the hand trial of #1772 an edit was unseen after 45 seconds and another after 135, while a copy had it at
once. A sentence typed two seconds before a run went to the graphic designer as the approved text. The gap came with the print
folder into the app (log 0196).

The issue proposed that a Doc without a content hash wait one run more after its approval or its last change. That does not
close the gap: an edit made just before that later run is as unseen as one made just before the first.

## Outcome

- **A text is given out only from a copy known to be the approved version**, whatever `modifiedTime` says.
- **A Doc with a hash is read before the copy and after it.** Both readings have to give the approved content and one
  `revisionId`, which moves even for an edit taken back.
- **A Doc without a hash is copied first and its copy waits**, 30 minutes at least, in the shared drive's bin. The copy does not
  change any more, and by then Drive lists every edit made before it. A later run that finds no revision since the marking takes it
  out and gives it out.
- **The wait is counted from the copy's creation on Drive.** Nothing is kept in the database, and runs by hand or close
  together shorten nothing. 30 minutes is many times the lag that was seen and less than the hour between two runs.
- **An edit Drive gives no time for is not a failed run.** The text is held and the sheet says so. A run fails over it only when
  the run an hour before met it too, since the same approval, because then Google describes the same Doc in another way (log 0202).

## What follows

- The text of a Doc with a picture reaches the designer about an hour later than others.
- **That the Docs API shows an edit at once is assumed, not measured.**
  [real-drive-round-trip.md](../../apps/publikace/docs/real-drive-round-trip.md) § The print folder tries it. If it is late too, every
  text goes through the waiting copy, which is one condition in `approvedCopy`.
- The issue's page still asks through `modifiedTime`: there a late time only delays the answer.

## Turned down

- **Keeping the waiting copy in the print folder**: for an hour the designer would have a text nobody vouches for at hand.
- **Waiting within the run**: a run ends within ten minutes, and the lag has no known limit.
- **Comparing the copy itself with the hash**: nobody knows whether Google gives the parts of a copy the same IDs, which are in
  the hashed content. A wrong guess would hold back every text.
- **Every text through the waiting copy at once**: the simplest, at the price of an hour for texts that can be compared.
