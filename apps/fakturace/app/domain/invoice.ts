import type { AccountId } from './account.ts'
import type { CustomerId } from './customer.ts'
import { formatDate } from './dates.ts'
import type { DocumentVersion } from './document-version.ts'
import type { DocumentSeries } from './invoice-number.ts'
import type { Hellers, Rounding } from './public/money.ts'
import { roundTotal } from './public/money.ts'
import type { RecurrenceId } from './recurrence.ts'

/**
 * The invoice model the whole app passes around.
 *
 * ## The state machine
 *
 * Issuing and sending are two acts, not one, and the design is emphatic about why:
 * issuing is an accounting act — it spends a number, freezes the amounts and starts
 * the payment term — while sending is a message to the customer that may go a day
 * later, by post, or never (some invoices are handed over in person). Collapsing
 * them loses the one state that most needs watching: **issued but not yet sent**,
 * where the clock is running and the customer does not know it.
 *
 *     draft ──issue──▶ issued ──send──▶ sent
 *       │                 │               │
 *       └── delete        └───────────────┴── cancel ──▶ cancelled
 *
 * Payment is not on that line. Money arriving does not move the document along —
 * it accumulates against it, and `payments` is where it goes.
 *
 * "Overdue" is not in that list. It is an issued or sent invoice whose due date has
 * passed, derived at render time — storing it would mean something had to go around
 * flipping invoices overdue at midnight.
 *
 * Statuses are English identifiers even though the spreadsheet stores Czech
 * ("Neuhrazeno" / "Uhrazeno" / "Storno"). Translating at the storage boundary is
 * the adapter's job; the domain should not be spelling its own state machine in a
 * display language.
 */
export type InvoiceStatus = 'cancelled' | 'draft' | 'issued' | 'sent'

/*
 * Note what is *not* a status: **paid**. Being paid is a fact about money, not a
 * step in the document's life — it is `payments` summing to the total, and it can
 * be half-true (`Částečně`) or more than true (`Přeplaceno`), which a status in a
 * line cannot express. Storing it as one would also mean two places could disagree
 * about whether an invoice is settled. The tag the list shows is `invoiceState`.
 */

/**
 * How the invoice reached the customer.
 *
 * Recorded because the design asks the "Odesláno" column to carry it: months later
 * it is the only thing that explains why an invoice has no e-mail against it.
 */
export type SendChannel = 'email' | 'in-person' | 'post'

export type InvoiceEventKind =
  | 'cancelled'
  | 'created'
  /**
   * A PDF came into being — its own version, its own hash, so its own creation.
   *
   * The one kind the history draws without an actor. Design's test is *"je ten řádek čin,
   * nebo důsledek?"*: this is a consequence of the act on the line below it, in the same
   * minute, and naming the actor twice would claim one act was two.
   */
  | 'documentVersioned'
  | 'edited'
  | 'issued'
  | 'paid'
  /** One payment rewritten where it stands; the line names what moved, old → new. */
  | 'payment-edited'
  /** One payment taken back, the others left standing. */
  | 'payment-removed'
  /**
   * The document was made again, from the same frozen data, as a new version.
   *
   * Not an edit and not a second issue: nothing about the doklad changed, only the file
   * beside it. It exists because the file on Drive stopped matching what was filed, and
   * the send refuses until a document the app itself made is sitting there (`8b`).
   */
  | 'refiled'
  /** The money went back to the customer, against a corrective document. */
  | 'refunded'
  | 'reminded'
  | 'restored'
  | 'returned'
  | 'sent'
  | 'unpaid'
  | 'written-off'

/**
 * One line of the document's history.
 *
 * Append-only by construction: nothing in the repository removes or rewrites an
 * entry, and the panel says so out loud. What gets recorded is the design's list — a
 * draft coming into being, issuing, the PDF, editing, sending and a reminder, payment,
 * one payment edited or removed, all of them taken back, and cancellation — and not, for
 * instance, opening the preview.
 */
export type InvoiceEvent = {
  /**
   * The money the entry is about, and null on every kind that is about none.
   *
   * On the payment lines the sentence names the payment — *Platba 45 000 Kč — převodem* — so
   * the figure has to be readable off the entry. It is also the only place it survives:
   * `removePayments` and `removePayment` drop the rows, and the card's footer promises the
   * trail does not go with them.
   */
  amount: Hellers | null
  at: Temporal.PlainDateTime
  /** Display name of whoever did it. */
  by: string
  /**
   * Which way *this* send went, and null on every other kind.
   *
   * `Invoice.sentVia` cannot answer for a history line: it holds the latest channel, so an
   * invoice handed over in person after an e-mail would relabel the older line. The card
   * puts the channel inside the sentence — *Odesláno e-mailem — adresa · jméno* — so it has
   * to be readable off the entry rather than parsed back out of `detail`.
   */
  channel: SendChannel | null
  /** The specifics: "položka 2: 18 000 → 19 800 Kč", or the address it went to. */
  detail: string
  kind: InvoiceEventKind
  /**
   * The day the act happened, when that is not the day it was written down.
   *
   * Null means the app watched it happen, so `at` is the moment. A date means somebody told
   * the app afterwards and this is the day they gave — a send that left in an envelope last
   * Tuesday. `Invoice.sentOn` cannot answer for a line, for the reason `channel` gives above:
   * it holds the latest, so a second send would relabel the first.
   *
   * It carries both halves of what `8b` asks the history for: the row leads with this day
   * rather than with `at`, and the entry is a hand-made record precisely when there is one.
   */
  occurredOn: Temporal.PlainDate | null
  /**
   * Which PDF version the entry is about, or null when it is about none.
   *
   * A number rather than something spelled into `detail`, because the design reads it
   * back: `5c` prints *"Sent — version 1 (PDF) to ucetni@skola11.external.test"* in the history
   * and *"version 1 went out on 9 Jul"* in the correction banner. Parsing that back out
   * of a Czech sentence would be a bug waiting for the first reworded string.
   */
  versionNumber: number | null
}

/**
 * The billed party, frozen onto the document.
 *
 * A copy of the customer's details as they stood when the invoice was written — see
 * `toBillingParty` for why this is a copy and not a reference.
 *
 * There is deliberately **no e-mail address here**. An e-mail is a delivery channel,
 * not something printed on the paper, so it belongs to the live customer record and
 * not to the frozen document. That distinction is what makes repairing a bounced
 * address safe: the customer is corrected and the message goes again, while the
 * document and its PDF stay exactly as the other side received them. The address a
 * document actually went to is recorded by `recordSent`, which is the honest record
 * of where it went.
 */
export type BillingParty = {
  city: string
  /** The party's register number — an IČO today; see `Customer.identificationNumber`. */
  identificationNumber: string
  name: string
  street: string
  taxNumber: string
  zip: string
}

/**
 * Our side of the page, frozen onto the document — the mirror of `BillingParty`.
 *
 * Everything here is printed, and everything here otherwise lives somewhere mutable —
 * the association's data in `Settings`, the signature on the account of whoever issues.
 * Without the copy, re-rendering a two-year-old invoice would print today's address,
 * today's footer and today's signature, and the document would quietly stop matching the
 * one the customer holds.
 *
 * **Copied when the invoice is created, and never again** — not at render, not on edit.
 * So a draft shows what it will print, and an issued document is beyond reach.
 * `restampOpenDrafts` is the one deliberate exception, and it only ever touches drafts.
 *
 * The signature is the one part stamped at issue instead, from the account that issues.
 * It says a named person issued this document, so until one has, there is none: a draft
 * carries no signature at all, whoever wrote it.
 *
 * `dueDays` is not here: it only ever derives `dueDate`, and the derived date is
 * already stored. Nor are the mail templates — they are not on the document, and if
 * they ever need freezing it is onto the record of the message that was sent.
 */
export type IssuingParty = {
  footer: string
  /**
   * Whether this document prints a QR payment code — `9a`'s *QR platba na faktuře*.
   *
   * Frozen for the reason everything else here is frozen, and the reason is sharper than
   * for the rest: the e-mail that carries the document **says** the code is in the
   * attachment. Read live, a setting turned on after issuing would make that sentence a
   * lie about a PDF nobody re-rendered — and it would make a standing order's invoices
   * disagree with a person's, since only one of those paths would have the setting to
   * hand.
   */
  qrOnInvoice: boolean
  signature: SignatureImage | null
  supplier: Supplier
  vatNote: string
}

export type InvoiceItem = {
  description: string
  /** 1-based, assigned on save over the surviving rows. */
  position: number
  quantity: number
  /** quantity × unitPrice, rounded once. */
  total: Hellers
  unit: string
  unitPrice: Hellers
}

/** Stable across the whole life of the record, including while it has no number. */
export type InvoiceId = string

/**
 * How the document asks to be paid.
 *
 * `PaymentMethod` minus `offset`: a set-off is how a debt gets settled, never how
 * somebody is asked to settle it. Structurally the same as `CustomerPayment`, so the
 * customer's preference assigns straight across — the types live apart because
 * `customer.ts` imports this module and not the other way round.
 */
export type InvoicePayment = Exclude<PaymentMethod, 'offset'>

/**
 * Which way the document leaves.
 *
 * The customer record knows three routes and the document two, because `5d` rules the
 * post out as a route of its own: whoever posts an envelope prints first. So `post` and
 * `in-person` both arrive here as `print`.
 */
export type InvoiceDelivery = 'email' | 'print'

/**
 * The word the sheet prints in front of the name of whoever issued the document.
 *
 * Two forms and no third: the slot under the strip holds exactly one person, so a spolek
 * or a pair of jednatelé never lands in it. Were one ever to, the answer is not a fifth
 * form — the label goes back to a noun (`Vystavitel:`) and the gender leaves the sheet
 * altogether (`Doklad 6e`).
 *
 * Stored as the bare word. The colon is punctuation the sheet adds.
 */
export type IssuerLabel = 'Vystavil' | 'Vystavila'

/** What an account that has never chosen issues under, and what every invoice ever written printed. */
export const DEFAULT_ISSUER_LABEL: IssuerLabel = 'Vystavil'

/**
 * How a sentence names the method — `6a`, one word in the instrumental.
 *
 * Two sets, not three: this one, which prose reads (*Platba 45 000 Kč — **převodem***, and
 * the sheet's *Úhrada: Převodem*), and `paymentMethodLabel`, which the form offers because
 * `5a` names the thing being chosen rather than answering "by what".
 */
const SENTENCE_METHOD_LABELS: Record<PaymentMethod, string> = {
  bank: 'převodem',
  card: 'kartou',
  cash: 'hotově',
  offset: 'zápočtem',
}

/** The word a sentence uses, lower case because it stands inside one. */
export function paymentMethodInSentence(method: PaymentMethod): string {
  return SENTENCE_METHOD_LABELS[method]
}

/**
 * The document's vocabulary, not the form's.
 *
 * The same word as `paymentMethodInSentence`, capitalised: *"velké písmeno na začátku
 * Převodem je pozice, ne řetězec"* — on the sheet the word stands alone as a value, in the
 * history it stands inside a sentence. Deriving it is what keeps the two from drifting into
 * a third wording. The document knows no set-off: `InvoicePayment` excludes it, because an
 * invoice cannot ask to be settled against something, only be recorded as having been.
 */
export function paymentOnDocumentLabel(payment: InvoicePayment): string {
  let word = SENTENCE_METHOD_LABELS[payment]
  return `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`
}

/**
 * The money changes hands at the counter, so none of it travels.
 *
 * `8a` calls this the one predicate the sheet and the e-mail share — "u hotovosti a karty
 * se neposílá platba" — and each surface draws its own conclusion from it: the sheet drops
 * the QR square, the message drops the account number, the variable symbol and the term.
 *
 * A corrective document that lowers the invoice is outside it either way: the money goes back.
 * One that raises it is paid like an invoice, and always by transfer (`7o`).
 */
export function isPaidInPerson(invoice: Invoice): boolean {
  return correctionDirection(invoice) !== 'decrease' && invoice.payment !== 'bank'
}

/**
 * The sentence that stands where the QR code would be, in the pieces each surface sets.
 *
 * The sheet emphasises {@link PaymentSentence.state} alone and the message the whole
 * sentence, so this returns the parts rather than one string; joined with a space they are
 * the same sentence on both — `9d` case 10 and `8a` share it word for word, and copying it
 * to the second surface is what would let the two drift apart.
 */
export type PaymentSentence = {
  /** "v hotovosti při předání." — the method, in the instrumental, and the moment. */
  closing: string
  opening: string
  /** "byla zaplacena" or "se platí", whichever the remainder makes true. */
  state: string
}

const IN_PERSON_CLOSINGS: Record<Exclude<InvoicePayment, 'bank'>, string> = {
  card: 'platební kartou při předání.',
  cash: 'v hotovosti při předání.',
}

/**
 * Null on a document whose money travels, which is the only state with nothing to say.
 *
 * The first slot follows the remainder, not a cell on the paper: covered in full reads
 * *byla zaplacena*, and anything still owed — a part payment included — reads *se platí*,
 * because "byla zaplacena" of a half-paid amount is untrue and how much has arrived is the
 * totals' line to give. Composed on every drawing of the sheet, so a reprint after the
 * money lands says so even though the first copy did not.
 */
export function paymentSentence(invoice: Invoice): PaymentSentence | null {
  let { payment } = invoice
  /* `isPaidInPerson` already rules out a transfer; naming it again is what narrows the
     method to the two the closing map holds. */
  if (payment === 'bank' || !isPaidInPerson(invoice)) return null

  return {
    closing: IN_PERSON_CLOSINGS[payment],
    opening: 'Částka',
    state: outstandingAmount(invoice.total, invoice.payments) === 0 ? 'byla zaplacena' : 'se platí',
  }
}

const IN_PERSON_DUE = 'Při předání'

/**
 * What stands for splatnost on the sheet — on the first page and on every one after it.
 *
 * One expression rather than one per surface: the panel and the continuation header answer
 * the same question two pages apart, and a date on the second is a contradiction of the
 * first rather than a repetition of it (`27 Doklad` 6c, *"opis téhož výrazu"*).
 *
 * The method alone decides it, not {@link isPaidInPerson}. The two differ only on a corrective
 * document, whose panel prints no term, so the continuation header is the one place the
 * difference could show — and handing it a date there would be a decision nobody has made.
 */
export function dueDateOnDocument(invoice: Invoice): string {
  return hasDueDateOnDocument(invoice) ? formatDate(invoice.dueDate) : IN_PERSON_DUE
}

/**
 * Whether {@link dueDateOnDocument} answers with a date, so a surface can tell whether there
 * is a term to count down to.
 *
 * The detail's band asks this. It says *"Splatnost už běží — zbývá 14 dní"*, which is a
 * sentence about a term running rather than a value, so `dueDateOnDocument` cannot carry it:
 * `Při předání` is not something days remain until. `23 Obrazovka faktury` 7c drops the sentence
 * there — *"nic neběží, faktura jen není v ruce"*.
 *
 * A predicate rather than the same comparison written out again at the call site: the branch
 * belongs beside the expression it decides, or the two drift the way the sheet's signature box
 * once did.
 */
export function hasDueDateOnDocument(invoice: Invoice): boolean {
  return invoice.payment === 'bank'
}

const DELIVERY_LABELS: Record<InvoiceDelivery, string> = {
  email: 'E‑mailem',
  print: 'Vytisknout a předat',
}

export function invoiceDeliveryLabel(delivery: InvoiceDelivery): string {
  return DELIVERY_LABELS[delivery]
}

/*
  Shared on purpose by whatever writes the choice — the form, or a switch that saves on the
  click — and the store that reads it back, and lenient the same way `readRounding` is: a
  value from outside the set falls back rather than throwing, because a stored row that
  predates a value must still open.
*/

export function readInvoicePayment(value: string): InvoicePayment {
  return value === 'card' || value === 'cash' ? value : 'bank'
}

export function readInvoiceDelivery(value: string): InvoiceDelivery {
  return value === 'print' ? value : 'email'
}

export function readIssuerLabel(value: string): IssuerLabel {
  return value === 'Vystavila' ? value : DEFAULT_ISSUER_LABEL
}

/**
 * What the document this record describes actually is.
 *
 * Both series live in this one type rather than in two, because they are the same
 * shape: a party, lines, a total, a history and a number. A corrective document is
 * an invoice that says the opposite thing about a smaller amount — its layout is
 * the invoice's minus the payment block, and it sorts in the same list. Splitting
 * them would duplicate every screen to gain a distinction only the number carries.
 */
export type Invoice = {
  cancelledOn: Temporal.PlainDate | null
  /** The party as printed — a snapshot, not a live reference. */
  customer: BillingParty
  /** Null for a customer that was typed straight onto an invoice and never saved. */
  customerId: CustomerId | null
  /**
   * Which way this document leaves, proposed from the customer and changeable on the
   * form — `5a`'s "podle odběratele, lze změnit".
   *
   * A copy rather than a lookup, for the reason every snapshot on here exists: the
   * document must not change when the customer's card does. It is also what the split
   * button reads to name its own act, so it has to be a fact about this invoice.
   */
  delivery: InvoiceDelivery
  /**
   * Where this invoice goes — the design's "E-mail pro odeslání".
   *
   * Deliberately outside `BillingParty`, because it is never printed. It is
   * proposed from the customer when the invoice is written and can be overridden
   * for this one document, the same way delivery is "podle odběratele, lze změnit".
   * Keeping it here is also what lets an invoice to a customer that was typed
   * inline and never saved still be sent.
   */
  deliveryEmail: string
  dueDate: Temporal.PlainDate
  /** Newest last. Append-only. */
  history: InvoiceEvent[]
  id: InvoiceId
  /** Our side of the page as printed — a snapshot taken when the invoice was created. */
  issuer: IssuingParty
  /** Ours, not theirs — never printed, editable in every state including paid. */
  internalNote: string
  /**
   * Proposed while the invoice is a draft, fixed at issue. Nothing displays it for a
   * draft (the design's "Vystaveno —"), but the form needs a date to derive the due
   * date from, and back-dating at issue is a real need.
   */
  issueDate: Temporal.PlainDate
  /** Display name of whoever issued it; printed above the signature. */
  issuedBy: string
  /**
   * The word printed in front of `issuedBy`, so that it agrees with the person it names.
   *
   * Stamped at issue from the account that issues, in the same movement as the name and
   * the signature: one datum in two fields, and the two can never disagree. A draft
   * carries the default and shows nothing — `showsSignStrip` prints no strip before issue.
   *
   * On the invoice and not looked up from the account, for the reason every snapshot on
   * here exists: somebody correcting their own profile must not restate a document
   * already in a customer's hands.
   */
  issuerLabel: IssuerLabel
  /**
   * The standing order this came out of, or null for an invoice somebody wrote.
   *
   * `issuedBy === SCHEDULER` was the only trace before, and it stops being enough the
   * moment a customer holds more than one plan: the design's list tags the row *Opakovaná*
   * and offers an action straight back to the rule, and "one of that school's three" is
   * not an answer. Kept on the invoice rather than looked up, because the plan can be
   * ended and the invoice still has to say where it came from.
   */
  recurrenceId: RecurrenceId | null
  items: InvoiceItem[]
  note: string
  /** `YYYYNNNN`, also the variable symbol. **Null until issued** — see `issueInvoice`. */
  number: string | null
  /**
   * The customer's own purchase order this invoice is billed under — "OBJ-2026-114".
   *
   * Theirs, not ours, and on the document rather than on the customer record: an order
   * covers one piece of work and one budget line, so a school with a club and a hall has
   * two live at once, and each gets a new number when the school year turns. A field on
   * the customer could hold one of those and would quietly go stale — and a stale order
   * number is worse than a blank one, because it looks filled in and gets the invoice
   * matched against a budget that is already spent.
   *
   * Never required. Whoever needs one fills it in.
   */
  orderNumber: string
  /**
   * How this document asks to be paid, frozen at issue.
   *
   * The customer's card proposes it and this keeps the copy, so correcting somebody's
   * standing preference never restates what an issued invoice asked for. It decides
   * what the sheet prints, and whether a QR code makes sense at all — one that paid
   * into the account on an invoice settled in cash is noise.
   */
  payment: InvoicePayment
  /** Money that arrived, newest last. Empty until something does. */
  payments: Payment[]
  /**
   * How this document's amount due was rounded off, frozen at issue.
   *
   * On the invoice and not looked up from the customer, for the reason every snapshot on
   * here exists: changing how somebody is billed next year must not silently restate what
   * they were charged last year. `total` is the rounded figure — what is owed, what the QR
   * code asks for and what payments are matched against — and the difference against the
   * lines is `roundingAmount`.
   */
  rounding: Rounding
  /**
   * The receivable was given up on. Null while it is still being chased.
   *
   * **A write-off is not a cancellation.** Cancelling voids the document; writing
   * off says the money will not be collected while the document, its number and its
   * amount all stand. That is why the dialog asks for no confirmation ritual — only
   * a reason and a date — and why the date is its own field: an accountant closing
   * a year needs to record it against that year, not against the day they got to it.
   */
  writeOff: { actKey: ActKey; on: Temporal.PlainDate; reason: string } | null
  /**
   * The money went back to the customer. Null on everything that is not a corrective
   * document, and on one whose refund has not been recorded yet.
   *
   * A date and nothing else, which `7m` decided against the four fields `7g` has: the amount
   * cannot differ, because the corrective document **is** the amount — *„vrací se celý
   * doklad"* — and the way it travels is printed on the document rather than chosen here.
   * A refund of half a corrective document is not a case this app has; partiality is
   * expressed by the size of the document, not by the size of its refund.
   *
   * What hangs on it is the invoice's addendum *vrátit … · ODD…*, which stands until this
   * is set — hence the primary action, and hence a receivable that would otherwise never
   * stop asking to be settled.
   */
  refund: { actKey: ActKey; on: Temporal.PlainDate } | null
  /**
   * The customer sent it back with something wrong on it. Null otherwise.
   *
   * This is what unlocks a sent invoice for editing. Editing one is otherwise
   * refused — the customer holds a copy that would stop matching — so the way back
   * in is an explicit act with a reason, and the reason is what the covering
   * sentence and the history entry are built from. Cleared when the corrected
   * document goes out again.
   */
  returnedForCorrection: { actKey: ActKey; on: Temporal.PlainDate; reason: string } | null
  /**
   * The e-mail carrying this invoice came back. Null otherwise.
   *
   * `3b` makes this a tag of its own — red, *"něco se pokazilo nebo uteklo"* — with the
   * reason as its second line: *"Nedoručeno · adresa neexistuje"*. It is not a status
   * the invoice moves into: the document is still issued and still owed, and the only
   * thing that changed is that the customer never saw it.
   *
   * Nothing pushes this. It comes from sweeping the mailbox for delivery failures and
   * matching them back to invoices — see `mail-bounces.server.ts`, which is explicit
   * that the matching is this app's job because only it knows what went where.
   *
   * Cleared by a send that succeeds, because the bounce was about the address that
   * failed and a later send went somewhere.
   */
  undelivered: { at: Temporal.PlainDateTime; reason: string } | null
  /**
   * Which run this document's number comes from, and what it therefore is.
   *
   * `invoice` for everything drafted and issued the ordinary way; `correction` for
   * a corrective tax document, which is created already issued — there is no draft
   * stage, because the thing it corrects is already in somebody's hands.
   */
  series: DocumentSeries
  /**
   * The document this one corrects, frozen. Null on an ordinary invoice.
   *
   * The number is copied rather than looked up: it is printed on the corrective
   * document, so it has to keep saying what it said even if the original is later
   * cancelled. The id is what makes the link on screen work.
   */
  corrects: { id: InvoiceId; number: string } | null
  /**
   * The press this document was issued by — see {@link ActKey}.
   *
   * The key of the act that *made* this document, where `writeOff.actKey` and
   * `returnedForCorrection.actKey` are keys of acts performed *on* it. It is what a second
   * press of one confirmation is recognised by: issuing a corrective document inserts a
   * row rather than moving the original, so the press that made it has nowhere else to be
   * recorded, and a spent `ODD` number is never handed out again.
   *
   * Null on everything no question created — an ordinary invoice, a duplicate, a preview,
   * a fixture — and a null key matches nothing, including another null.
   */
  actKey: ActKey
  /** How many reminders have gone out. Shown beside "Po splatnosti". */
  reminders: number
  /**
   * The day this document was issued with the print landing, or null.
   *
   * Not proof that paper came out — the app cannot see a printer — but the one thing it does
   * know, and the only thing `5d`'s *Vytištěno* band may stand on. A plain *Vystavit* on a paper
   * invoice leaves it null, which is what keeps that band from claiming a print that never
   * happened. It is a state of the app rather than of the doklad, so no surface prints it as data.
   */
  printedOn: Temporal.PlainDate | null
  /** Set on the replacement when a cancelled invoice is re-issued. */
  replacesNumber: string | null
  sentOn: Temporal.PlainDate | null
  sentVia: SendChannel | null
  status: InvoiceStatus
  total: Hellers
  /**
   * Every PDF ever filed for this document, newest last. Empty until the first render.
   *
   * A list rather than the single `fileId`/`fileUrl` this used to carry, because `5c`
   * promises that *"older versions stay with the document for download"* — and one
   * field can only ever remember the latest. See `document-version.ts`.
   */
  versions: DocumentVersion[]
}

/** What the invoice form supplies. Everything else is derived or assigned. */
export type InvoiceDraft = {
  customer: BillingParty
  customerId: CustomerId | null
  delivery: InvoiceDelivery
  deliveryEmail: string
  dueDate: Temporal.PlainDate
  issueDate: Temporal.PlainDate
  items: InvoiceItem[]
  note: string
  orderNumber: string
  payment: InvoicePayment
  rounding: Rounding
}

export type Supplier = {
  accountNumber: string
  city: string
  email: string
  /** Without spaces. The QR payment's `ACC:` field is built from this. */
  iban: string
  ico: string
  name: string
  /** Entry in the public register of associations, printed in the footer. */
  registration: string
  street: string
  web: string
  zip: string
}

export type InvoiceDefaults = {
  /** Added to the issue date when neither the form nor the customer says otherwise. */
  dueDays: number
  /** Body of the e-mail an invoice goes out with. Carries `{…}` placeholders. */
  emailTemplate: string
  footer: string
  /** Body of the overdue reminder. Same placeholders. */
  reminderTemplate: string
  /**
   * Whether the document carries a QR payment code — `9a`'s *QR platba na faktuře*.
   *
   * A setting rather than a choice per invoice: it says how this association bills, and
   * a code that came and went between documents would teach a customer to look for
   * something that is sometimes not there.
   *
   * It also decides one sentence in the e-mail. `8a` prints *"QR kód pro platbu je na
   * faktuře v příloze."* only when there is one — the sentence is a claim about the
   * attachment, so it may not be made when the attachment carries no code.
   */
  qrOnInvoice: boolean
  /** Printed under the total, in the association's own wording. Customary, not required. */
  vatNote: string
}

/**
 * The signature printed above the issuer's name, uploaded on Váš účet and belonging to
 * the account that uploaded it — there is no organisation-wide one.
 *
 * A reference rather than the image. The bytes live in `db/blobs/` under the sha256 of
 * their own content — see `docs/signature.md` for why they are not in the database — and
 * this is the key that finds them.
 *
 * Google's HTML-to-PDF converter resolves no external images, so the printable document
 * needs a `data:` URI; `signatureDataUrl()` builds one at render time from the bytes on
 * disk. What the renderer wants does not decide what every row mentioning the issuer has
 * to store.
 *
 * Note there is no stored width. The Apps Script version reads one out of the PNG's
 * IHDR chunk because its renderer needs explicit dimensions; CSS does not.
 */
export type SignatureImage = {
  /** Original file name, shown in the settings UI. */
  fileName: string
  /** sha256 of the PNG's bytes, in hex — the key it is stored under. */
  key: string
}

export type Settings = {
  invoice: InvoiceDefaults
  /**
   * Za spolek podepisuje — the account the scheduler issues under, since the invoices it
   * writes at four in the morning have nobody signed in to name.
   *
   * An account rather than a name or a second signature: it is a person the app already
   * knows, so the document gets their display name on *Vystavil* and their signature above
   * it, and a change of chairman is one edit here rather than a migration.
   *
   * Null before anybody has been named, and the tick issues anyway — holding up money for
   * a picture is the worse failure.
   */
  signingAccountId: AccountId | null
  supplier: Supplier
  /**
   * The MJ column's vocabulary — see `app/domain/public/units.ts`.
   *
   * Settings rather than a constant because what an association bills in is not
   * something the code can know, and deliberately *not* part of `IssuingParty`: an
   * invoice keeps the unit it was written with as its own text, so editing this list
   * never reaches a document that already exists.
   */
  units: string[]
}

/**
 * Takes the copy of ourselves that goes onto a document.
 *
 * A copy, not a reference — the whole point of `IssuingParty`. Nested objects are
 * cloned too, so a later edit of the settings cannot reach through into an invoice
 * that was already written.
 *
 * The signature comes in separately because it comes from somewhere else: the account
 * doing the writing, not the association's row.
 */
export function toIssuingParty(settings: Settings, signature: SignatureImage | null): IssuingParty {
  return {
    footer: settings.invoice.footer,
    qrOnInvoice: settings.invoice.qrOnInvoice,
    signature: signature === null ? null : { ...signature },
    supplier: { ...settings.supplier },
    vatNote: settings.invoice.vatNote,
  }
}

/**
 * Whether a document would print anything different if it were written today.
 *
 * About the association's data only. The signature is somebody's own, and uploading one
 * must not mark every open draft — including other people's — as needing a restamp.
 */
export function issuerDiffers(issuer: IssuingParty, settings: Settings): boolean {
  let current = toIssuingParty(settings, issuer.signature)

  return (
    issuer.footer !== current.footer ||
    issuer.qrOnInvoice !== current.qrOnInvoice ||
    issuer.vatNote !== current.vatNote ||
    (Object.keys(current.supplier) as (keyof Supplier)[]).some(
      (field) => issuer.supplier[field] !== current.supplier[field],
    )
  )
}

/**
 * The tag on the status cell.
 *
 * Not the same thing as `InvoiceStatus`: "overdue" is derived, and the design's
 * priority rule — a problem outranks a countdown — is what decides which tag wins
 * when an invoice is both sent and late.
 */
export type InvoiceState =
  | 'cancelled'
  | 'correcting'
  | 'correction'
  | 'draft'
  | 'issued'
  | 'overdue'
  | 'overpaid'
  | 'paid'
  | 'partial'
  | 'sent'
  | 'uncollectible'
  | 'undelivered'

const STATE_LABELS: Record<InvoiceState, string> = {
  cancelled: 'Storno',
  correcting: 'K opravě',
  undelivered: 'Nedoručeno',
  correction: 'Opravný doklad',
  draft: 'Koncept',
  issued: 'K odeslání',
  overdue: 'Po splatnosti',
  overpaid: 'Přeplaceno',
  paid: 'Zaplacená',
  partial: 'Částečně',
  sent: 'Odeslaná',
  uncollectible: 'Nedobytná',
}

export function stateLabel(state: InvoiceState): string {
  return STATE_LABELS[state]
}

/**
 * Whether the days to the due date are being counted yet.
 *
 * `5d`, *Splatnost a papír*: paper is not overdue until it has been handed over, and until then no
 * days are counted. An e‑mail invoice counts from issuing, even unsent — between issuing and
 * sending there is only a click, and *„Splatnost už běží"* (`7c`) is the one push that gets it out
 * of *K odeslání*. Paper has a band that waits for the handover instead.
 *
 * The date itself never moves: it is printed on the document the customer holds, so the handover
 * starts the counting and leaves *11. 8.* standing.
 */
export function hasDueDateStarted(invoice: Invoice): boolean {
  return invoice.delivery !== 'print' || invoice.status !== 'issued'
}

/**
 * Whether this paper invoice is waiting for somebody to say it was handed over.
 *
 * The condition `5d`'s *Vytištěno* band stands under. It yields only to a record of the handover or
 * of a send made another way, both of which move the status — nothing hides it.
 */
export function awaitsHandover(invoice: Invoice): boolean {
  return invoice.status === 'issued' && invoice.delivery === 'print' && invoice.printedOn !== null
}

/**
 * Whether the handover also records the money — `5d`, *Při předání zaplaceno*.
 *
 * Where it changes hands at the handover, cash or card, and only while something is still owed: a
 * paper invoice paid ahead of the handover would otherwise be offered a second, empty payment.
 */
export function offersPaidHandover(invoice: Invoice): boolean {
  return isPaidInPerson(invoice) && isOutstanding(invoice)
}

/**
 * An issued or sent invoice whose due date has passed.
 *
 * A draft has no term running, and a paid or cancelled invoice is owed by nobody —
 * so neither can be overdue however old the date on it is. Nor can paper that has not been
 * handed over — see {@link hasDueDateStarted}.
 */
export function isOverdue(invoice: Invoice, today: Temporal.PlainDate): boolean {
  if (invoice.status !== 'issued' && invoice.status !== 'sent') return false
  if (!hasDueDateStarted(invoice)) return false
  if (isSettled(invoice) || invoice.writeOff !== null) return false
  return Temporal.PlainDate.compare(invoice.dueDate, today) < 0
}

/**
 * Whether this press has already been recorded against the invoice.
 *
 * The question a second press of one confirmation has to be answered with, and the reason it
 * is asked of the invoice rather than of one field of it: the acts that carry a key write to
 * four different places, and a key belongs to one drawing of one question, so it can only
 * ever have been written by the act that drew it.
 *
 * The last clause is the one that is not about an act performed *on* this document: `actKey`
 * is the press that created it, and leaving it out would make the answer smaller than the
 * question. It cannot collide with the other three, because the drawing that issued a document
 * is never the drawing that later pays it or writes it off.
 *
 * A null key has recorded nothing. An act no question stands behind — the bulk mark-paid, the
 * scheduler — carries none, and two of those are two acts.
 */
export function wasPressed(invoice: Invoice, key: ActKey): boolean {
  if (key === null) return false

  return (
    invoice.payments.some((paid) => paid.actKey === key) ||
    invoice.writeOff?.actKey === key ||
    invoice.returnedForCorrection?.actKey === key ||
    invoice.refund?.actKey === key ||
    invoice.actKey === key
  )
}

/** Everything asked for has arrived. */
export function isSettled(invoice: Invoice): boolean {
  return invoice.total > 0 && settledTotal(invoice.payments) >= invoice.total
}

/**
 * Whether this corrective document is still waiting for the money to go back.
 *
 * The condition the primary action stands under (`7d`, *„dokud vrácení není zapsané"*) and the
 * one the doklad's *Vráceno …* is the other half of — written once here so the button and the
 * sentence cannot come to disagree about what "recorded" means.
 *
 * Cancelling takes it away rather than leaving it unanswered for ever: a corrective document
 * issued by mistake is voided, and `7j` makes storno the way out precisely so the invoice's
 * *vrátit …* goes with it. Nothing is owed back on a document that no longer stands.
 */
export function awaitsRefund(invoice: Invoice): boolean {
  return (
    correctionDirection(invoice) === 'decrease' &&
    invoice.status !== 'cancelled' &&
    invoice.refund === null
  )
}

/**
 * What an invoice still has open through a corrective document: money to send back, or money
 * still to come in.
 */
export type CorrectionAddendum = {
  amount: Hellers
  id: InvoiceId
  kind: 'refund' | 'top-up'
  number: string
}

/** A corrective document as a row of an invoice's totals: its number and its signed change. */
export type CorrectionRow = { amount: Hellers; id: InvoiceId; number: string }

/**
 * What the totals column of an invoice's detail adds up to — `Platba a akce dokladu` 7h, with `25 Opravný doklad` 7j and 7o, as design settled it on 13 Sep 2026.
 *
 * One rule decides every row: **the column holds only what changes this invoice's receivable.**
 * Its payments and its standing decreases do, so they are rows in it and the bottom line counts
 * them. An increase does not — it is a receivable of its own, counted once, on itself — so it is
 * listed apart, under the column, and never enters the sum. A cancelled corrective document
 * changes nothing and is in neither.
 *
 * The bottom line is what is left of the invoice (*Nezaplaceno*), or, once a decrease takes it
 * below zero, what goes back (*K vrácení odběrateli*) — and after the refund is written down, the
 * day it went (*Vráceno ⟨datum⟩*), because an obligation turns into a dated fact rather than into
 * a nought, the way *K úhradě* turns into *Zaplaceno ⟨datum⟩*.
 */
export type InvoiceSettlement = {
  bottom:
    | { amount: Hellers; kind: 'unpaid' }
    | { amount: Hellers; kind: 'refund-owed' }
    | { amount: Hellers; kind: 'refunded'; on: Temporal.PlainDate }
  decreases: CorrectionRow[]
  /** Whether anything stands against the total — without it the column is the total alone (`7b`). */
  hasBreakdown: boolean
  /** Unpaid increases, with what is left of each. */
  openIncreases: CorrectionRow[]
  payments: Payment[]
}

export function settlementOf(invoice: Invoice, corrections: readonly Invoice[]): InvoiceSettlement {
  let standing = corrections
    .filter((correction) => correction.corrects?.id === invoice.id)
    .filter((correction) => correction.status !== 'cancelled')
    .toSorted((left, right) => (left.number ?? '').localeCompare(right.number ?? ''))

  let decreasing = standing.filter((correction) => correctionDirection(correction) === 'decrease')
  let decreases = decreasing.map((correction) => ({
    amount: correction.total,
    id: correction.id,
    number: correction.number ?? '',
  }))
  let openIncreases = standing
    .filter((correction) => correctionDirection(correction) === 'increase')
    .filter((correction) => isOutstanding(correction))
    .map((correction) => ({
      amount: amountOutstanding(correction),
      id: correction.id,
      number: correction.number ?? '',
    }))

  let payments = confirmedPayments(invoice.payments)
  let balance =
    invoice.total +
    decreases.reduce((sum, row) => sum + row.amount, 0) -
    settledTotal(invoice.payments)

  let bottom: InvoiceSettlement['bottom'] = { amount: Math.max(0, balance), kind: 'unpaid' }
  if (balance < 0 && decreasing.length > 0) {
    let refunds = decreasing.map((correction) => correction.refund)
    bottom = refunds.every((refund) => refund !== null)
      ? {
          amount: -balance,
          kind: 'refunded',
          on: refunds
            .map((refund) => refund!.on)
            .reduce((latest, on) => (Temporal.PlainDate.compare(on, latest) > 0 ? on : latest)),
        }
      : { amount: -balance, kind: 'refund-owed' }
  }

  return {
    bottom,
    decreases,
    hasBreakdown: payments.length > 0 || decreases.length > 0,
    openIncreases,
    payments,
  }
}

/**
 * The line an invoice carries under its state while one of its corrective documents is open —
 * `7j`'s *vrátit 45 000 Kč · ODD20260003* and `7o`'s *doplatit 3 500 Kč · ODD20260004*.
 *
 * The invoice keeps its own state either way: what is open is on the other document, and this
 * only says where. A decrease is open until its refund is written down, an increase until it is
 * paid; a cancelled one is open for nothing.
 *
 * The newest open one when there are several. Design has not drawn that case, and the cell has
 * room for one line (`05 Řádek tabulky` → *Buňka stavu*, *„nejvýš jedna doplňková řádka"*).
 */
export function correctionAddendum(
  invoice: Invoice,
  corrections: readonly Invoice[],
): CorrectionAddendum | null {
  let open = corrections
    .filter((correction) => correction.corrects?.id === invoice.id)
    // `ODDYYYYNNNN` sorts as it was issued, so the last one standing is the newest.
    .toSorted((left, right) => (left.number ?? '').localeCompare(right.number ?? ''))
    .map((correction): CorrectionAddendum | null => {
      if (awaitsRefund(correction)) {
        return {
          amount: correctionSize(correction),
          id: correction.id,
          kind: 'refund',
          number: correction.number ?? '',
        }
      }
      if (correctionDirection(correction) === 'increase' && isOutstanding(correction)) {
        return {
          amount: amountOutstanding(correction),
          id: correction.id,
          kind: 'top-up',
          number: correction.number ?? '',
        }
      }
      return null
    })
    .filter((addendum) => addendum !== null)

  return open.at(-1) ?? null
}

/**
 * Which tag the status cell shows.
 *
 * One tag, never two, and the design fixes which one wins when several are true at
 * once: a problem outranks a countdown, and a countdown outranks a plain fact. Its
 * collision table, in order:
 *
 * - **cancelled** beats everything. A written-off document is out of play whatever
 *   money once moved against it;
 * - **partial** beats overdue — "Částečně zaplacená + po splatnosti → Částečně",
 *   because part-paid-and-late is chased differently from unpaid-and-late;
 * - **overpaid** and **paid** are settled states, so nothing is overdue under them;
 * - otherwise the document's own status stands.
 */
export function invoiceState(invoice: Invoice, today: Temporal.PlainDate): InvoiceState {
  if (invoice.status === 'cancelled') return 'cancelled'
  /*
   * A corrective document that lowers the invoice is grey in the design's palette — "mimo hru
   * nebo jen fakt". Nothing is owed on it and nothing is chased, so none of the states below
   * apply; it simply says what it is. One that raises the invoice is a receivable and goes
   * through the invoice's states (`7o`): the kind of document is carried by its number, not
   * by the tag.
   */
  if (correctionDirection(invoice) === 'decrease') return 'correction'
  // Given up on: the document stands, the money is not coming, and nothing below
  // applies — there is nothing left to chase or count down to. A payment that comes
  // anyway takes the write-off away, so the money below is read again.
  if (invoice.writeOff !== null) return 'uncollectible'
  if (invoice.status === 'draft') return 'draft'

  /*
   * Above the money, deliberately. An invoice sent back with something wrong on it
   * is waiting on us, and the design is explicit that this must outrank being late:
   * otherwise the row would ask for a reminder when what it needs is a correction.
   */
  if (invoice.returnedForCorrection !== null) return 'correcting'

  let settled = settledTotal(invoice.payments)
  if (settled > 0 && settled < invoice.total) return 'partial'
  if (invoice.total > 0 && settled > invoice.total) return 'overpaid'
  if (isSettled(invoice)) return 'paid'

  /*
   * `3b`'s collision table: *"Vystavená + e-mail se nedoručil → Nedoručeno"*. It sits
   * below the money and above being late, and both halves of that are deliberate.
   *
   * Below the money, because a payment that arrived is proof the invoice reached
   * somebody — the bounce is stale news and the row has nothing left to ask for.
   *
   * Above overdue, because the design's rule for a collision is that the cell shows
   * *"ten, který si žádá akci"*. Chasing a customer who never received the invoice is
   * the wrong action; fixing the address and sending again is the right one.
   */
  if (invoice.undelivered !== null) return 'undelivered'

  if (isOverdue(invoice, today)) return 'overdue'
  return invoice.status
}

/**
 * How much of the invoice can still be changed.
 *
 * - `free` — a draft. No number, nowhere in the books, nothing recorded.
 * - `recorded` — issued but not sent. The customer has not seen it, so it can still
 *   be corrected; the number and issue date stay, and the change goes in the history.
 * - `locked` — it has left the building. The customer holds a document that would no
 *   longer match, so the answer is a credit note and a new invoice, not an edit. Only
 *   the internal note stays editable, in every state.
 */
export type EditMode = 'free' | 'locked' | 'recorded'

export function editMode(invoice: Invoice): EditMode {
  if (invoice.status === 'draft') return 'free'
  if (invoice.status === 'issued') return 'recorded'
  // A return for correction is exactly the act of unlocking a sent document, so it
  // gets the same latitude an issued one has: the number and the issue date stay,
  // and the change goes into the history.
  if (invoice.returnedForCorrection !== null) return 'recorded'
  return 'locked'
}

/** Shown under the wordmark before anyone has filled the supplier in. */
const FALLBACK_ORGANISATION = 'Vedneměsíčník, z. s.'

/**
 * What to call the association in the interface chrome.
 *
 * The supplier's name is a settings field and starts out empty, but the shell has
 * to say *something* under the wordmark on every page — including the settings page
 * where the name is about to be typed in.
 */
export function organisationName(settings: Settings): string {
  return settings.supplier.name === '' ? FALLBACK_ORGANISATION : settings.supplier.name
}

/**
 * The order every list of invoices is shown in: newest first, drafts on top.
 *
 * Drafts have no number to sort by and are the thing most likely to be waiting on
 * someone, so they go above everything in the order they were created — which their
 * ids happen to encode.
 *
 * It lives here rather than in a repository so that every implementation sorts by
 * the same function instead of by its own idea of the same rule. A store may narrow
 * the set (one year, one customer) however it likes; the order is not its business.
 */
export function compareByNewest(left: Invoice, right: Invoice): number {
  if (left.number === null && right.number === null) return right.id.localeCompare(left.id)
  if (left.number === null) return -1
  if (right.number === null) return 1
  return right.number.localeCompare(left.number)
}

/** Sums line totals. Integer addition, because the rounding already happened per line. */
export function sumItems(items: readonly InvoiceItem[]): Hellers {
  return items.reduce((total, item) => total + item.total, 0)
}

/**
 * The rounding line: what was added or taken off to reach the amount due.
 *
 * Derived rather than stored, because it is the difference between two numbers the
 * document already carries, and two ways of saying the same thing are two ways to
 * disagree. Zero when nothing rounded, which is when the document leaves the line out.
 */
export function roundingAmount(invoice: Invoice): Hellers {
  return invoice.total - sumItems(invoice.items)
}

/**
 * Whether this document carries a QR payment — on the sheet, in the filed PDF, and as
 * the claim the e-mail makes about its attachment.
 *
 * One predicate for all three, because they were three copies that had already drifted
 * apart on the corrective document. It is {@link showsQrSquare} plus **a number**: the QR
 * pays a variable symbol, and one that paid an unidentifiable amount into the account is
 * worse than none. That is the whole of the difference, and writing it as a difference is
 * what keeps a draft's placeholder appearing exactly where the code later will.
 */
export function hasPaymentQrCode(invoice: Invoice): boolean {
  return invoice.number !== null && showsQrSquare(invoice)
}

/**
 * Whether the sheet keeps room for the code, whether or not one exists yet.
 *
 * A document that will carry a code once it is issued shows the square with *Doplní se při
 * vystavení* in it, so the draft looks like the invoice it becomes. Where no code is ever
 * coming, the block goes entirely — label and all. Left in, it promises the reader
 * something the filed PDF never brings. Four ways that happens:
 *
 * - the `9a` switch was off when the document was written;
 * - the money changes hands at the counter, so there is nothing to scan;
 * - a corrective document, where the money goes the other way;
 * - **nothing is left to pay** — `9d` case 6. A code that collected a settled invoice a
 *   second time is the one outcome here worse than carrying no code at all.
 */
export function showsQrSquare(invoice: Invoice): boolean {
  return (
    invoice.issuer.qrOnInvoice &&
    invoice.payment === 'bank' &&
    correctionDirection(invoice) !== 'decrease' &&
    outstandingAmount(invoice.total, invoice.payments) > 0
  )
}

/** Counts towards what is owed: issued or sent, and not settled yet. */
export function isOutstanding(invoice: Invoice): boolean {
  if (invoice.status !== 'issued' && invoice.status !== 'sent') return false
  /* Nothing is owed on a corrective document that lowers the invoice. One that raises it is a
     receivable of its own and counts here — once, on itself, never on the invoice (`7o`). */
  if (correctionDirection(invoice) === 'decrease') return false
  // Written off is not owed: "Nezaplaceno padá na nulu, ale částka nezmizí" — the
  // amount lives on under its own heading, not in what anybody is still chasing.
  if (invoice.writeOff !== null) return false
  return !isSettled(invoice)
}

/** What is still owed on this invoice. Zero once it is settled. */
export function amountOutstanding(invoice: Invoice): Hellers {
  if (invoice.status === 'cancelled' || invoice.status === 'draft') return 0
  return outstandingAmount(invoice.total, invoice.payments)
}

const CHANNEL_LABELS: Record<SendChannel, string> = {
  email: 'e‑mailem',
  'in-person': 'osobně',
  post: 'poštou',
}

export function sendChannelLabel(channel: SendChannel): string {
  return CHANNEL_LABELS[channel]
}

export function parseSendChannel(value: string): SendChannel | null {
  return value === 'email' || value === 'post' || value === 'in-person' ? value : null
}

/**
 * A draft dressed as a stored invoice, for tests that need an `Invoice` to reason
 * over without a repository behind it.
 *
 * `number` stays null unless the caller passes one, which is the honest answer for
 * an invoice nobody has issued: numbers are spent at issue and never handed out
 * twice, so a value that invented one would be a document somebody could pay
 * against. An issued invoice is the other case — the caller passes its number in,
 * and the variable symbol follows from it.
 *
 * The issuer is passed in for the same reason it is frozen on a real invoice: the
 * party belongs to the document rather than to today's settings.
 */
export function previewInvoice(
  draft: InvoiceDraft,
  issuedBy: string,
  issuer: IssuingParty,
  number: string | null = null,
): Invoice {
  return {
    ...draft,
    cancelledOn: null,
    history: [],
    id: 'preview',
    internalNote: '',
    issuedBy,
    issuer,
    // The default, because a preview has no issuing account to ask: the word is settled
    // by whoever presses Vystavit, and nobody has.
    issuerLabel: DEFAULT_ISSUER_LABEL,
    number,
    corrects: null,
    actKey: null,
    payments: [],
    recurrenceId: null,
    reminders: 0,
    returnedForCorrection: null,
    undelivered: null,
    series: 'invoice',
    printedOn: null,
    refund: null,
    writeOff: null,
    replacesNumber: null,
    sentOn: null,
    sentVia: null,
    status: number === null ? 'draft' : 'issued',
    orderNumber: draft.orderNumber,
    rounding: draft.rounding,
    total: roundTotal(sumItems(draft.items), draft.rounding),
    versions: [],
  }
}

/*
 * ─── Payments ───────────────────────────────────────────────────────────────
 *
 * Money lives here rather than in its own module because it is only ever money
 * *against an invoice*: every function below takes the invoice's total or its
 * payments, and nothing outside this file constructs a payment on its own.
 */

/**
 * Money that arrived against an invoice.
 *
 * ## Why a payment is a record and not a flag
 *
 * It used to be `paidOn: PlainDate | null` on the invoice, which can only answer
 * "is it paid". The design asks three harder questions the flag cannot reach:
 *
 * - **how much came** — a customer who sends 4 000 against an 8 400 invoice leaves it
 *   `Částečně`, with the rest still owed. A boolean has to call that either paid or
 *   unpaid, and both are lies;
 * - **when it came** — the payment date decides which month the money shows up in,
 *   and that is not the day somebody got round to clicking. "Zaplaceno v červenci"
 *   would otherwise depend on when the office opened its post;
 * - **how it came** — a bank transfer reconciles against a statement, cash does not.
 *
 * More than one payment against one invoice is normal, not exotic: a part payment
 * and then the remainder is two records, and both belong in the history.
 *
 * ## `confirmed`
 *
 * Every payment a person types is confirmed by the act of typing it. The field
 * exists for the payments that will one day arrive from the bank statement sheet,
 * which the app does not own: a matched payment is *offered*, and only becomes a
 * fact when somebody agrees it is one. Modelling that now costs a boolean and saves
 * reworking every sum later.
 */

export type PaymentId = string

/**
 * The confirmation an act was written by, so that pressing it twice is not two acts.
 *
 * The server mints one when it draws a question and the form carries it back, which is what
 * makes a repeat recognisable at all: comparing the figures would refuse two genuine payments
 * of 4 500 Kč on the same day, while the question a press answers is unique to that press.
 *
 * Null for an act no question stands behind — the bulk *Označit zaplacené*, the scheduler, a
 * fixture — and a null key matches nothing, including another null.
 */
export type ActKey = string | null

/**
 * How the money arrived. Czech labels live in `paymentMethodLabel`, the same split
 * the invoice statuses use — identifiers are English, the display language is not.
 */
export type PaymentMethod = 'bank' | 'card' | 'cash' | 'offset'

export type Payment = {
  /** The press this was written by — see {@link ActKey}. */
  actKey: ActKey
  amount: Hellers
  /** False only for a payment proposed from outside the app and not yet accepted. */
  confirmed: boolean
  id: PaymentId
  method: PaymentMethod
  /** The day the money arrived, which decides the month it is counted in. */
  on: Temporal.PlainDate
}

/** What the form supplies. The id and `confirmed` are the store's business. */
export type PaymentDraft = {
  /** The press this answers — see {@link ActKey}. */
  actKey: ActKey
  amount: Hellers
  method: PaymentMethod
  on: Temporal.PlainDate
}

const METHOD_LABELS: Record<PaymentMethod, string> = {
  bank: 'Bankovní převod',
  card: 'Kartou',
  cash: 'Hotově',
  offset: 'Zápočtem',
}

export function paymentMethodLabel(method: PaymentMethod): string {
  return METHOD_LABELS[method]
}

export function parsePaymentMethod(value: string): PaymentMethod | null {
  return value === 'bank' || value === 'card' || value === 'cash' || value === 'offset'
    ? value
    : null
}

/** Every method, in the order the dialog offers them — the common one first. */
export const PAYMENT_METHODS: readonly PaymentMethod[] = ['bank', 'cash', 'card', 'offset']

/**
 * The choice that says the others do not fit, last in both lists below.
 *
 * It is never a reason in its own right: *„slovo, které nic neříká, nesmí být to, co v historii
 * za rok zůstane"* (`7e`), and on `7i` it would be printed as the corrective document's item.
 */
export const OTHER_REASON = 'Jiný důvod'

/**
 * The reasons `7e` offers for writing a receivable off, in its order.
 *
 * The stored value is the text itself rather than a key — `7e`: *„přeformulovaná volba nepřepíše
 * staré záznamy a nežádá migraci"*, so what was written off under one wording keeps it.
 */
export const WRITE_OFF_REASONS: readonly string[] = [
  'Odběratel v likvidaci / insolvenci',
  'Vymáhání by bylo dražší než pohledávka',
  'Dohodou — dlužné částky se nebude vymáhat',
  OTHER_REASON,
]

/** The reasons `7i` offers for a corrective document, in its order. Stored as text, as above. */
export const CORRECTION_REASONS: readonly string[] = [
  'Plnění se neuskutečnilo',
  'Sleva dohodnutá po vystavení',
  'Chyba v částce nebo v položkách',
  'Odběratel plnění vrátil',
  OTHER_REASON,
]

/**
 * The one string a reason is stored as, from a choice and the box under it.
 *
 * `''` when nothing known was chosen, which the store refuses with its own sentence; `null` when
 * the choice was {@link OTHER_REASON} and the box is empty, which only the form can say, because
 * the store never sees the choice. The box counts for nothing under any other choice — `7e`:
 * *„Vyplňuje se jen u volby Jiný důvod"*.
 */
export function resolvedReason(
  options: readonly string[],
  choice: string,
  custom: string,
): string | null {
  if (!options.includes(choice)) return ''
  if (choice !== OTHER_REASON) return choice
  let typed = custom.trim()
  return typed === '' ? null : typed
}

/**
 * What has actually landed.
 *
 * Unconfirmed payments are deliberately **not** counted. A proposal from the bank
 * sheet must not quietly settle an invoice — until somebody accepts it, the money
 * is not ours to count, and the invoice keeps asking to be chased.
 */
export function settledTotal(payments: readonly Payment[]): Hellers {
  return payments.reduce((sum, payment) => (payment.confirmed ? sum + payment.amount : sum), 0)
}

/** Payments waiting for somebody to say yes. */
export function unconfirmedPayments(payments: readonly Payment[]): Payment[] {
  return payments.filter((payment) => !payment.confirmed)
}

/**
 * Money that has landed, oldest first — one row each in the sheet's totals.
 *
 * Ordered here rather than at the two places that draw it: the sheet prints the rows and
 * `paginateSheet` counts them, and a list they disagreed about would be a page break in
 * the wrong place. Unconfirmed payments are left out for the reason `settledTotal` leaves
 * them out of the sum — a proposal from the bank sheet has not settled anything, so a
 * document deducting it would understate what is owed.
 */
export function confirmedPayments(payments: readonly Payment[]): Payment[] {
  return payments
    .filter((payment) => payment.confirmed)
    .sort((left, right) => Temporal.PlainDate.compare(left.on, right.on))
}

/** What is still owed, floored at zero — an overpayment is not a negative debt. */
export function outstandingAmount(total: Hellers, payments: readonly Payment[]): Hellers {
  return Math.max(0, total - settledTotal(payments))
}

/** How much more arrived than was asked for, or zero. */
export function overpaidAmount(total: Hellers, payments: readonly Payment[]): Hellers {
  return Math.max(0, settledTotal(payments) - total)
}

/**
 * Which way a corrective document moves the invoice it corrects, read off the sign of what it
 * stores — below zero lowers it (`7j`), above zero raises it (`7o`). Null on an ordinary invoice.
 *
 * The one place the direction is decided. Everything that differs between the two — the panel,
 * the QR, the total's label, the message, the refund — asks this, so a surface cannot come to
 * treat a document as the other kind by testing `series` alone.
 */
export function correctionDirection(invoice: Invoice): 'decrease' | 'increase' | null {
  if (invoice.series !== 'correction') return null
  return invoice.total < 0 ? 'decrease' : 'increase'
}

/**
 * The symbol a payment is paired by — its own field, which on an invoice happens to equal the
 * number and on a corrective document does not (`7o`).
 *
 * An increase is paid under the corrected invoice's number: *„odběratel má v šanonu fakturu
 * a opíše symbol, který zná"*, and a symbol derived from `ODD20260004` would be `20260004`, an
 * invoice that exists. A decrease asks for no payment and carries none. A draft has no number to
 * give yet.
 */
export function variableSymbol(invoice: Invoice): string | null {
  let direction = correctionDirection(invoice)
  if (direction === 'decrease') return null
  if (direction === 'increase') return invoice.corrects?.number ?? null
  return invoice.number
}

/**
 * How much a corrective document moves, without its direction — for the places that name the
 * amount in a sentence rather than print it in a column (`7m`: *Označit vrácení 45 000 Kč?*).
 */
export function correctionSize(invoice: Invoice): Hellers {
  return Math.abs(invoice.total)
}

/**
 * The days *Zaplaceno* counts, both ends included. `month` is null when it counts a whole year.
 *
 * The year picker decides it, `3a`: the current year is counted by its current month, any other
 * by the whole year — *„měsíc v uzavřeném roce nikdo nehledá"*.
 */
export type PaidPeriod = {
  from: Temporal.PlainDate
  month: number | null
  to: Temporal.PlainDate
}

export function paidPeriod(year: number, reference: Temporal.PlainDate): PaidPeriod {
  if (year === reference.year) {
    return {
      from: reference.with({ day: 1 }),
      month: reference.month,
      to: reference.with({ day: reference.daysInMonth }),
    }
  }

  return {
    from: Temporal.PlainDate.from({ day: 1, month: 1, year }),
    month: null,
    to: Temporal.PlainDate.from({ day: 31, month: 12, year }),
  }
}

/**
 * The money that arrived between two days, and how many invoices it arrived against.
 *
 * By the payment's date and never the invoice's: *„Zaplaceno nejsou faktury, ale peníze, které
 * přišly, a ty patří do období, kdy dorazily"* (`3a`). So a part payment counts as the part it
 * was, and an overpayment as the money it was.
 *
 * A write-off adds nothing because it is not a payment — *„odpis není příjem"* — while what did
 * arrive before it stays counted. A cancelled invoice adds nothing at all: what came against a
 * document nobody owes on is not the association's income.
 */
export function paidBetween(
  invoices: readonly Invoice[],
  from: Temporal.PlainDate,
  to: Temporal.PlainDate,
): { count: number; total: Hellers } {
  let paid = { count: 0, total: 0 }

  for (let invoice of invoices) {
    if (invoice.status === 'cancelled') continue

    let arrived = settledTotal(
      invoice.payments.filter(
        (payment) =>
          Temporal.PlainDate.compare(payment.on, from) >= 0 &&
          Temporal.PlainDate.compare(payment.on, to) <= 0,
      ),
    )
    if (arrived === 0) continue

    paid.count += 1
    paid.total += arrived
  }

  return paid
}

/**
 * The day the invoice was settled: the date of the payment that closed it.
 *
 * Null while anything is still owed. The *latest* payment date rather than the
 * first, because the invoice was only paid once the last part of it arrived.
 */
export function settledOn(total: Hellers, payments: readonly Payment[]): Temporal.PlainDate | null {
  if (settledTotal(payments) < total || total <= 0) return null

  let confirmed = payments.filter((payment) => payment.confirmed)
  return confirmed.reduce<Temporal.PlainDate | null>(
    (latest, payment) =>
      latest === null || Temporal.PlainDate.compare(payment.on, latest) > 0 ? payment.on : latest,
    null,
  )
}
