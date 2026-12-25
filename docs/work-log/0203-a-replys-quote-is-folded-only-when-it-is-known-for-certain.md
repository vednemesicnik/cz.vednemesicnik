# 0203. A reply's quote is folded only when it is known for certain

- Date: 2026-12-24
- Later: 0207
- Issues: #1763, epic #1595

## Context

A provider answered _Souhlasím_ above the quoted request and wrote an objection under it. The card in _Ke kontrole_
cut the message at twelve lines, so the objection was hidden right above _Je to souhlas_. The same objection could
also be lost before any card: the database keeps the first 10 000 characters of a reply, and a request with many
artworks is longer.

The mail script hands over a whole message, its quote marked with `>`, exactly when something is written below a
quoted line. Otherwise it gives only the text above the quote.

## Outcome

- **The card shows everything written outside the quote, and each quoted e-mail closed under one line** (`13k`).
- **A quote is folded only when it is certain**: its lines start with `>`, a mail client's introduction stands above
  the first of them, and the person wrote something below. Anything else is shown as before, cut at twelve lines
  with the way to the whole of it.
- **When a reply is over the limit, the quote is shortened**, never what the person wrote as long as it fits beside
  the quotes' introductions. Here `>` alone is enough, since the gap stays in sight.

The rule is in `apps/publikace/app/domain/reply-parts.ts`, the stored text in `stored-reply.ts`. The PDF in `Licence`
and what counts as an exact consent do not change.

## What follows

- An answer between the quoted lines stays in sight. Words on a line that itself starts with `>` do not: under a
  known quote they cannot be told from it, whether the client marked the line or the person did. That is why the line
  says how much it hides and never that nothing of the sender's is there.
- A quote without `>`, as Outlook and Seznam write it, is cut off by the mail script before the app sees it, with
  whatever stands below it.
- A reply already cut at the limit before this stays cut.
- An introduction is folded with its quote only when its first line has a date and a time. Otherwise it stays in sight
  with the person's words above it. A sentence of theirs with both, right above an introduction that begins in an
  unknown way, is still taken for its start.
- A client whose introduction is not recognised is a reason to extend the rule, with its real shape in a test.

## Turned down

- **Folding every line with `>`**: a person may start a line with it, and a line hidden by mistake may be the one that
  takes a consent back.
- **Raising the limit**: the quote would still count against what the person wrote, only later.
- **Telling the quote by comparing it with the e-mail we sent**: clients wrap and change it, and the conversation may
  quote the newsroom's answer instead of the request.
