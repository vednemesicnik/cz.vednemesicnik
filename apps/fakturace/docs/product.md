# What Fakturace does

Two or three people who run the association use it. It answers three questions: what to invoice,
what has not been sent yet, and what has not been paid. How it is built is in
[architecture.md](architecture.md); the words it uses are in [copy-context.md](copy-context.md).

## People

- **An editor** signs in with a Google account of the association that is in one of the Google groups an
  administrator added in Nastavení. Every editor may issue, send, cancel, correct and record payments;
  there is no difference among them.
- **An administrator** (_správce_) changes Nastavení and nothing else by it: who gets in, the bank
  account, who signs for the association. They see invoices and customers only when they are an editor
  too. The first one is named by the deployment, the others are added in Nastavení.
- **A customer** (_odběratel_) never signs in. They receive the document and the e-mail with it.
- **The accountant** never signs in either. They read a spreadsheet the app writes.

## An invoice

**Issuing and sending are two acts.** Issuing spends a number, freezes the amounts and starts the
payment term. Sending is a message that may go a day later, by post, by hand, or never. The state
that most needs watching stands between them: issued, and not sent yet (_K odeslání_). Whoever issues
an invoice chooses what comes next: write the e-mail, print it and hand it over, download the PDF, or
nothing more. The way of the invoice's delivery is chosen in advance. When something is missing, the
same question says what, and sends an administrator to Nastavení and everybody else to them.

A draft (_Koncept_) has no number, can be changed freely and can be deleted. Until it is issued it
follows our own details in Nastavení: a changed bank account is on every open draft at once. The
customer's details are its own copy, but for an address that was missing: until it is whole on a
draft, the draft takes over what is changed at the customer, unless somebody typed other details
there. No invoice to a customer from the list is issued while the address on it is incomplete. An
issued invoice that nobody outside has seen can still be corrected: the number and the issue date
stay, and the change is written into its history. Once it has gone, it is locked, and a correction
is either a return (_Vrátit k opravě_), which unlocks it with a reason, or a corrective document.
Cancelling and writing off ask for a reason too, which stays in the history. An invoice with any
payment on it, in part or in full, is cancelled only after the payments are taken back.

**Being paid is not a status.** Money adds up against a document, payment by payment, so it can be
partial (_Částečně_) or more than was asked (_Přeplaceno_). Each payment can be edited or taken back
on its own. Payments of several invoices are recorded from the list at once, each for the whole of what
is left on it; one that somebody settled meanwhile is left out. Being overdue is worked out from the due date whenever it is shown and is stored nowhere.

An invoice shows one tag, the one that asks for something to be done. The order is in
`invoiceState()` (`app/domain/invoice.ts`): sent back for correction stands above the money, the money
above an undelivered e-mail, and that above being overdue.

| Tag                                     | When                                                             |
| --------------------------------------- | ---------------------------------------------------------------- |
| _Koncept_                               | not issued                                                       |
| _K odeslání_                            | issued, not sent                                                 |
| _Odeslaná_                              | sent, inside its term                                            |
| _Po splatnosti_                         | the due date has passed and money is missing                     |
| _Částečně_ · _Zaplacená_ · _Přeplaceno_ | by what has arrived                                              |
| _Nedoručeno_                            | the e-mail came back                                             |
| _K opravě_                              | returned to us with a reason                                     |
| _Nedobytná_                             | written off; a payment that comes anyway takes the write-off off |
| _Storno_                                | cancelled                                                        |
| _Opravný doklad_                        | a corrective document that lowers the invoice                    |

## What never changes

- **What is issued is frozen.** The customer, our own details, the amounts, the rounding and the
  signature are copied onto the document. A later change in Nastavení or on the customer's card never
  reaches it, so a reprint two years on says what the customer received.
- **A number is never given out twice**, even when the document that had it is gone. A gap in the
  series is allowed. An invoice's number is `YYYYNNNN` and is its variable symbol; a corrective
  document's is `ODDYYYYNNNN`. Both start again every January. An invoice taken over from the old
  spreadsheet keeps the shorter `YYYYNNN` it was issued with, and the series goes on after it: after
  `2027004` comes `20270005`.
- **Every version of the document is kept as a record** of what it said. A new one is made when
  something printed changes, and when somebody has the file on Drive written again because it no
  longer matches. The PDF on Drive is one file, which the new version overwrites.
- **The history only grows.** Taking a payment back removes the payment, not its line. It names whoever
  did something by the name they have now, with their address where two people share it.

## Corrective documents

A corrective document names the invoice it corrects and a reason, and either lowers or raises it. One
that lowers it asks for nothing; that the money went back is recorded on it. One that raises it is
paid like an invoice, under the invoice's variable symbol.

## Customers

A customer has the billing details, the e-mail addresses, a payment term of 1 to 365 days, a way of delivery and of
payment, a rounding, and a note nobody outside sees. The details can be filled from the business
register (ARES) by the company number, where an invoice is written. Without a whole address the
customer can be saved and not invoiced. An invoice can also be written for somebody who is not saved.

_Přehled_ of a customer says what is past its day, never the whole debt in red, and lists every
invoice they have. A reminder is offered for the longest late invoice that waits for one,
never one paid in part: the e-mail asks for the whole amount. The list offers a customer in the archive only the way back, after that reminder.

**A customer with an invoice or a standing order is archived, never deleted.** Both ask first, and
whatever a deletion is refused for is said in its dialog. An archived customer is out of the choice on
a new invoice, their invoices stay, and their standing orders are paused; which of them the archive
paused is not kept, so the page says only that they are. Coming back does not start them again.

## Standing orders

_Opakování_ belongs to the customer, not to an invoice: it holds its own lines and prices, a period
(a month, a quarter, half a year, a year), a start and an end (after a number of dates, on a day,
or when somebody ends it). The count takes in the dates that left only a draft. Its amount is rounded as
the customer's invoices are today. On the day it leaves an issued invoice, or a draft where somebody
wants to read it first; with billing details missing it leaves a draft too. It never sends. Who
set one up, changed it last, paused it or ended it is kept, with the day. After an outage it owes one invoice, the latest, and not the whole
backlog. For the days before somebody set it up, switched it on again or gave it another schedule it owes
nothing: the next invoice is the one the screen names.

It starts from an invoice the customer already got, whose lines and order number it copies, or from
empty lines; nothing ties it to that invoice afterwards. A description can hold marks for the month, the
year, the quarter and the billed period, which every invoice fills in for its own day, and the form shows
the dates and the filled-in text before anything is saved. Each rule has a page of its own: what comes
next, what it bills, the invoices it issued, and what waits for a person, a draft with the reason it was
left and an issued invoice nobody has sent.

Pausing and switching on ask nothing, since each undoes the other. **Ending asks first and cannot be
undone**; the drafts it left stay. A rule that has written nothing can be deleted, after a question too;
one that has stays among the finished ones. While the customer is in the archive a rule is only read.

It issues under the person who signs for the association, and asks first whether they are still in one
of the groups:

- **in one**, it issues; so it does without a name while nobody is appointed;
- **in none**, it leaves a draft at once;
- **nobody can say**, it writes nothing and tries again every hour. 24 hours after the first attempt it
  leaves a draft.

A draft it left where it was to issue says why, over its content and in its history. Whoever issues it
then signs it themselves.

## Sending

The e-mail goes from the association's own mailbox with the PDF attached, in the text of the template
from Nastavení, which can be changed before it goes. The app reads the failures that come back to
that mailbox, marks the invoice _Nedoručeno_, and offers to repair the address and send it again. A
reminder is written the same way, always by a person: none goes by itself. How many have gone is kept.

## Nastavení

Open to administrators alone. One page with a section for each topic, as in the other Remix apps:
access (the Google groups whose members get in, and the administrators); the organisation; signatures; invoicing
(the account, the term, the footer, the QR code); the texts of the e-mails; the units; the accountant's
spreadsheet; the app's Google account with the mailbox the e-mails leave from; and the background jobs.
A value has a row and is changed in a dialog over the page. A long topic is a section with a sentence
on its state and a link to its own page: the texts of the e-mails, the units and the jobs.

Nobody can remove themselves or the last administrator. The last group can go, and then nobody works
with invoices until another is added. An administrator who is in no group is told so on the page.

_Podpisy_ name who signs for the association, chosen among the people who have signed in, and list whose
signatures are stored, without showing them. Only somebody in one of the groups can be appointed, and
the page says when the appointed person has left them. An administrator removes a signature and ends an
appointment, each on its own: without a signature the documents carry the name alone. An issued invoice
keeps the signature it went out with.

_Účty Fakturace_ hold the Google account the accountant's spreadsheet is written as. An administrator connects
it, and until it is connected the page and a strip over every administrator's page say that the
spreadsheet is not written; everything else works.

_Změny Nastavení_, a page the last section leads to, lists every change of all of it for good: which
field, the old and the new value, who and when. A long text says only that it changed, with its former
wording folded under the row. Žádosti has the same page.

What a person sets for themselves is not here: their signature and the word printed before their name are on
_Váš podpis_, a page of its own that the panel leads to from under the name. The app is light or
dark as the person's device is, until the apps share one switch (#1976).

The units are what an item of an invoice may be counted in, a row each. The one taken off the list stays
on the invoices that have it. A list of what is invoiced, with its prices, is not there (#2076).

_Tabulka pro účetní_ leads to the spreadsheet and says as of when it agreed with the books.

_Úlohy na pozadí_ show when each job runs, how its runs of the last 30 days ended and who started one by
hand. **Only an administrator starts one**, since _Opakované faktury_ issues real invoices. When a job
fails twice in a row or stops reporting, a strip over every administrator's page says what may be wrong
because of it. _Tabulka pro účetní_ is left out of it while the app's account is not connected, since the
strip about the account says the same.

## Decisions

- The database is the source of truth. The PDFs on Drive and the accountant's spreadsheet are what
  the app writes, and neither is read back.
- No VAT: the association does not pay it.
- One currency, the Czech koruna, counted in hellers.
