# 0237. Fakturace takes over the old invoices as sent, and only what the spreadsheet knows

- Date: 2026-12-29
- Issues: #1955, #1603, #1602

## Context

The invoices issued before Fakturace are rows of a spreadsheet behind an Apps Script. It knows less
about an invoice than Fakturace keeps: not when or how it was sent, how it was paid, what the
association's details were on the day, or the earlier versions of a corrected document. Its numbers
have seven digits, Fakturace's eight.

## Outcome

**An import adds what the spreadsheet knows and leaves the rest empty.** An unpaid invoice is
_Odeslaná_ with no day of sending. The history has the issue, the payment and the cancellation, each
with its day and the spreadsheet as its source, and no invented time or person. Two things the store
requires are filled in: a payment is a bank transfer, which every old document asked for, and our
details are those of the list _Nastavení_.

**The PDF on Drive is the document.** The import reads each one for its hash and renders nothing.

**One row that cannot be read stops the whole import.** The counts and the totals by year and state
are compared before the transaction commits.

**A number is ordered by its year and its place, not as text**, since `2027004` and `20270005` belong
to one series.

## What follows

- The details of the association on an old invoice may differ from its PDF where they have changed
  since. The PDF is what holds.
- An invoice paid in cash is corrected by hand after the import.
- The script and its modules are used once and go away after the go-live (#1956). What stays is the
  reading and the order of the shorter numbers, and the source in the history.
- How the import is run and undone:
  [architecture.md](../../apps/fakturace/docs/architecture.md#the-import-of-the-old-invoices).

## Turned down

- **_K odeslání_ for the unpaid ones.** The app would offer to send them again and let them be
  rewritten, though the customers have them.
- **Leaving out a row that does not fit and listing it**, as the import of Publikace's newsroom did
  ([0181](0181-the-newsroom-roster-lives-in-publikace-and-its-import-only-adds.md)). An invoice left out is a gap in the accounts.
- **Renumbering to eight digits.** The number is printed on the document and is the variable symbol of
  its payment.
- **Rendering the PDFs anew.** The document would differ from the one the customer received.
