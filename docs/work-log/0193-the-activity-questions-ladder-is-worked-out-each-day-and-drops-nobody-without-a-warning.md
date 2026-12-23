# 0193. The activity question's ladder is worked out each day, and drops nobody without a warning

- Date: 2026-12-23
- Issues: #1733, #1591

## Context

Log 0191 put the answer to the question and the rule of who is active into Publikace. What asks, reminds and
drops was still the sheet's script, which asks everybody each September and keeps its rungs in Script Properties
(log 0072). It dropped people by the calendar alone, whether or not the warning before it had left. Publikace's
own jobs run since log 0192, but the digest sends one e-mail a day, and this job may send a hundred in a row.

## Outcome

- **The step in force is worked out from the database every day**, from the day the question was confirmed, the
  notices confirmed and today. Only the highest step due goes. An e-mail that no longer holds is therefore not
  sent again and needs no mark of its own.
- **The final warning is a condition of the drop, not its predecessor.** It has to be confirmed at least seven
  days before, at an address the person still has, and the last one confirmed counts. The warning names the later of day 84 and seven days ahead,
  so a drop can come later than the e-mail said, never earlier.
- **An e-mail is written before it is sent**, and its row's ID is the Mailer's key on every attempt. A step is done
  once one of the person's addresses confirmed it; the others it was tried at in vain are tried again while it is
  in force.
- **Only an address the Mailer refuses for its shape is passed over.** Every other failure fails the run, so a fault in
  a message of ours does not quietly stop the question for everybody.
- **A round opens in March and in September only, first in September 2027**, for everybody at once. The guard
  is in the code, so a release in the winter does not ask in March.
- **A round nobody was confirmed as asked in passes to the next term** with its link, or it would keep the person
  from being asked for good. So does one whose ladder was over without a drop, for want of an address or of a
  confirmed warning.
- **The notice of a drop stops with the 30 days to return.** Sent to an address corrected later, it would open the way
  back again months after the drop.
- **The e-mails carry no name.** Everybody on the roster is to have an address of their own, so nobody has to be told
  whose e-mail it is.
- **Only the final warning says what happens without an answer.** The question goes to people who work on every
  issue and send no articles; there it would read as a threat.

## What follows

- The job is behind the release gate (`app/jobs/released-jobs.server.ts`) until #1734 turns it on and shows the
  editors who answered. A plain reply to an e-mail reaches the newsroom and somebody has to enter it, or the person is
  dropped all the same.
- Another job that sends many e-mails can take over the batch: worked out and written in one transaction, sent
  outside it, confirmed together.
- [apps/publikace/docs/product.md](../../apps/publikace/docs/product.md) and
  [apps/publikace/docs/architecture.md](../../apps/publikace/docs/architecture.md) describe the current state.

## Turned down

- **A column for the step or for a closed e-mail.** It would have to be kept true through every contribution, answer
  and change by an editor.
- **A drop on day 84 whatever was sent**, as the script had it. An outage of the mail service would drop people who
  heard nothing.
- **The name in the subject and above the greeting**, for two people who read one mailbox. Everybody else would
  read it for nothing.
- **A sentence on the page that people often stop without telling anybody.** Whoever is on the page came from the
  e-mail, which says it; read twice it sounds like a reproach.
