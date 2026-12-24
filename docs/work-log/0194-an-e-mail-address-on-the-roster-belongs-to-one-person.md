# 0194. An e-mail address on the roster belongs to one person

- Date: 2026-12-23
- Issues: #1743, #1588

## Context

The roster (0181) let two people have one address and refused only the same name with the same address.
The proposals (0184, 0186) were built to match: a return asked who of several people comes back, the last
known leaving day decided for all of them, and whose a contribution was went by the name. The question
whether somebody goes on with Vedneměsíčník (0191) broke it: its e-mails and links name nobody, so of
two people reading one mailbox neither could tell whose question it is, and one could answer for the
other.

## Outcome

- **An address has one owner, in the newsroom or outside it**, held by a unique index on
  `roster_emails (email)`. Every write looks the owner up first, in its own transaction, and says who it is.
- **The app never decides whose an address is.** The same person, a typing error and an address left on an
  old record look alike to it, even where the names agree. The error leads to the owner's record, where a
  person takes the address off.
- **A proposal from an address somebody outside the newsroom has can only bring them back.** Adding a new
  person or giving the address to somebody else is gone from that card. When no contribution carries the
  owner's name, the card warns before the return.
- **An enrolment in Žádosti is accepted as the owner of its address, or not at all.** The applicant proved
  the address by a code, so it is most likely the same person under another name. The dialog shows both
  names and what to do when it is not. Publikace answers any other choice with `changed`, which the
  contract had already.

## What follows

- The migration fails on a database where two people have one address, and Publikace then does not start.
  Production is counted before the release that carries it, and a shared address is settled by hand in the
  app. A failed migration leaves nothing behind.
- Two authors of one article, or an author and a provider, may still give one address in a form. They are
  not on the roster; together they are one proposal.
- A mailbox two people really share can be on the roster at one of them only. The other one is kept without
  it.

## Turned down

- **Moving the address over from the form.** Its owner, whom the editor does not see there, would lose it.
- **Offering a namesake or a new person beside the owner in Žádosti.** Either would fail in Publikace, since
  the address cannot be written to them.
- **Rebuilding `roster_emails` with the address as its key.** The index holds the same rule and copies no
  row.
