import { CANCEL_REASON_MISSING, RETURN_REASON_MISSING } from '../domain/act-reason.ts'
import type { Customer, CustomerId } from '../domain/customer.ts'
import { toBillingParty, toInvoiceDelivery } from '../domain/customer.ts'
import { now, today } from '../domain/dates.ts'
import { documentEnding, documentHeading } from '../domain/document-name.ts'
import type { DocumentVersionDraft } from '../domain/document-version.ts'
import { currentVersion } from '../domain/document-version.ts'
import {
  describeChanges,
  describePaymentChange,
  hasEditSinceFiled,
} from '../domain/invoice-diff.ts'
import { missingBeforeIssue } from '../domain/invoice-form.ts'
import type {
  ActKey,
  Invoice,
  InvoiceDraft,
  InvoiceEvent,
  InvoiceEventKind,
  InvoiceId,
  IssuerLabel,
  IssuingParty,
  Payment,
  PaymentDraft,
  PaymentId,
  RefusedSigner,
  SendChannel,
  Settings,
  SignatureImage,
} from '../domain/invoice.ts'
import {
  amountOutstanding,
  correctionDirection,
  correctionSize,
  DEFAULT_ISSUER_LABEL,
  editMode,
  hasConfirmedPayment,
  isSettled,
  paymentMethodInSentence,
  settledTotal,
  sumItems,
  wasPressed,
} from '../domain/invoice.ts'
import type { Author, PersonAuthor } from '../domain/person.ts'
import type { Hellers } from '../domain/public/money.ts'
import { roundTotal } from '../domain/public/money.ts'
import type {
  RecurrenceEnd,
  RecurrenceId,
  RecurrenceItem,
  RecurrencePlan,
  RecurrencePlanDraft,
} from '../domain/recurrence.ts'
import { recurringItems, rescheduled } from '../domain/recurrence.ts'
import { repositoryError } from './invoice-repository.ts'

/**
 * What the store does to an invoice, apart from how it is kept.
 *
 * A method of `InvoiceRepository` is two things stuck together: the rules of the transition —
 * which states it may be reached from, what it records, what it refuses — and the rows it
 * reads and writes. The rules are here, so the store's own job is reading a record, calling
 * one of these, and storing what comes back.
 *
 * ## Shape
 *
 * Every function takes the invoice as it stands and returns the next one, or throws
 * `RepositoryError` with a sentence the person at the form should read. Nothing here
 * mutates its argument, so a caller that throws away the result has changed nothing.
 *
 * What a store must supply rather than derive: ids, an allocated document number,
 * and the `IssuingParty` read out of settings. Those are the things a repository
 * knows and a transition cannot.
 *
 * ## The clock
 *
 * These call `now()` and `today()` directly instead of taking a clock. The history
 * timestamp is the moment the transition happened, and a store has no better answer
 * for that than the domain does — threading a clock through every call site would
 * add a parameter to sixteen functions to change nothing about what they do.
 */

/**
 * Appends to the history without ever rewriting what is already there.
 *
 * What an entry `carries` beyond its sentence is named rather than positional, because most
 * kinds carry none of it and a call reaching the last one past two nulls is a call nobody can
 * read. Each of the three is a datum the card sets *inside* the sentence — the version
 * (`5c` prints *"Odesláno — verze 1 (PDF)"*), the send's route, the payment's figure — so none
 * of them can be spelled into `detail` and parsed back out of Czech.
 */
function withEvent(
  invoice: Invoice,
  kind: InvoiceEventKind,
  by: Author,
  detail = '',
  carries: {
    amount?: Hellers | null
    channel?: SendChannel | null
    occurredOn?: Temporal.PlainDate | null
    versionNumber?: number | null
  } = {},
): InvoiceEvent[] {
  return [
    ...invoice.history,
    {
      amount: carries.amount ?? null,
      at: now(),
      by,
      channel: carries.channel ?? null,
      detail,
      kind,
      occurredOn: carries.occurredOn ?? null,
      signer: null,
      versionNumber: carries.versionNumber ?? null,
    },
  ]
}

/** Who writes a document: whom its history records, and the name the document itself carries. */
export type Drafting = { actor: Author; name: string }

/** How the invoice is referred to in an error: its number, or "koncept". */
export function invoiceLabel(invoice: Invoice): string {
  return invoice.number === null ? 'Koncept' : `${documentHeading(invoice)} č. ${invoice.number}`
}

/** Positions survive whatever the form posted: 1-based, in the order given. */
function positioned(draft: InvoiceDraft) {
  return draft.items.map((item, position) => ({ ...item, position: position + 1 }))
}

/**
 * A new draft, with the settings read onto it.
 *
 * `issuer` comes from the caller because it is read from the settings — see
 * `IssuingParty`. The form does not supply it, which is why it is not on `InvoiceDraft`.
 */
export function buildDraft(
  draft: InvoiceDraft,
  by: Drafting,
  id: InvoiceId,
  issuer: IssuingParty,
): Invoice {
  let items = positioned(draft)

  return {
    actKey: null,
    cancelledOn: null,
    corrects: null,
    customer: { ...draft.customer },
    customerId: draft.customerId,
    delivery: draft.delivery,
    deliveryEmail: draft.deliveryEmail,
    dueDate: draft.dueDate,
    history: [
      {
        amount: null,
        at: now(),
        by: by.actor,
        channel: null,
        detail: '',
        kind: 'created',
        occurredOn: null,
        signer: null,
        versionNumber: null,
      },
    ],
    id,
    internalNote: '',
    issueDate: draft.issueDate,
    issuedBy: by.name,
    issuer,
    /* The default until `applyIssue` stamps the word of whoever issues, the same shape
       `issuer.signature` has: a draft prints no strip, so it has nothing to agree with. */
    issuerLabel: DEFAULT_ISSUER_LABEL,
    items,
    note: draft.note,
    number: null,
    orderNumber: draft.orderNumber,
    payment: draft.payment,
    rounding: draft.rounding,
    payments: [],
    recurrenceId: null,
    reminders: 0,
    returnedForCorrection: null,
    undelivered: null,
    sentOn: null,
    sentVia: null,
    series: 'invoice',
    status: 'draft',
    total: roundTotal(sumItems(items), draft.rounding),
    printedOn: null,
    refund: null,
    writeOff: null,
    versions: [],
  }
}

/**
 * A copy of an invoice as a fresh draft.
 *
 * Everything the original earned stays with the original: the number, the dates it
 * was issued and paid on, and its history. What copies is the work — who it is for
 * and what it says. The issuer is stamped fresh from current settings rather than
 * copied, for the same reason: duplicating is new work.
 */
export function buildDuplicate(
  invoice: Invoice,
  by: Drafting,
  id: InvoiceId,
  issuer: IssuingParty,
): Invoice {
  return {
    /* No key, for the same reason there is no `corrects`: the press that duplicates is a
       press of *Duplikovat*, and carrying the original's would let a repeat of the act that
       made it be answered with this document. */
    actKey: null,
    cancelledOn: null,
    // A duplicate is new work of the ordinary kind, never a corrective document.
    corrects: null,
    // The order comes with it: a duplicate exists to bill the same thing again, and
    // whoever it is for is expecting it under the same number until they say otherwise.
    orderNumber: invoice.orderNumber,
    payment: invoice.payment,
    rounding: invoice.rounding,
    customer: { ...invoice.customer },
    customerId: invoice.customerId,
    // Copied from the original rather than re-read from the customer's card, like every
    // other field here: a duplicate repeats what was billed, not what is agreed today.
    delivery: invoice.delivery,
    deliveryEmail: invoice.deliveryEmail,
    dueDate: invoice.dueDate,
    /* The one line in the app that keeps another document's number, and the exception is
       named rather than general: a line carries what the screen does not, and a duplicate
       draws its origin nowhere — the history above does not come with it, so this is the
       only lasting trace of where the draft came from. `z faktury`, the preposition the
       recurrence screen already uses for the same relation. */
    history: [
      {
        amount: null,
        at: now(),
        by: by.actor,
        channel: null,
        detail: invoice.number === null ? '' : `z faktury ${invoice.number}`,
        kind: 'created',
        occurredOn: null,
        signer: null,
        versionNumber: null,
      },
    ],
    id,
    internalNote: '',
    issueDate: today(),
    issuedBy: by.name,
    issuer,
    // Not copied from the original: the word agrees with whoever issues this document,
    // and nobody has yet.
    issuerLabel: DEFAULT_ISSUER_LABEL,
    items: invoice.items.map((item) => ({ ...item })),
    note: invoice.note,
    number: null,
    payments: [],
    recurrenceId: null,
    reminders: 0,
    returnedForCorrection: null,
    undelivered: null,
    sentOn: null,
    sentVia: null,
    series: 'invoice',
    status: 'draft',
    total: invoice.total,
    printedOn: null,
    refund: null,
    writeOff: null,
    versions: [],
  }
}

/**
 * Refuses an issue that must not spend a number.
 *
 * Separate from `applyIssue` so that every reason to refuse is known *before* the
 * ledger moves. Allocating and then throwing would burn the number — recoverable,
 * but a gap somebody has to explain to an auditor for no reason at all.
 *
 * This is where the form's rules are enforced, because it is the moment they are *for*:
 * `9c` — *"Koncept se uloží i s chybami — vystavení je zamčené, dokud nejsou opravené."*
 * The draft goes back through `toFormValues` rather than growing a second rule set, so
 * the sentence the form would have shown beside the field is the sentence read here.
 *
 * The supplier's details are checked in the settings, which every open draft carries: a blank
 * IBAN is fixed in Nastavení, and the draft that has been waiting for it is issuable the
 * moment it is.
 */
export function assertIssuable(invoice: Invoice, settings: Settings): void {
  if (invoice.status !== 'draft') {
    throw repositoryError(`${invoiceLabel(invoice)} už je vystavená.`)
  }

  let missing = missingBeforeIssue(invoice, settings)
  if (missing.length === 0) return

  throw repositoryError(`Fakturu nelze vystavit — ${missing.join(' ')}`)
}

/**
 * Who a document names and who actually issued it.
 *
 * The same person every time somebody presses the button, and two different answers on the
 * night the scheduler writes one: the document names the person appointed to sign for the
 * association, because an invoice has to name a person a customer can ask for, while the
 * history records the machine that did it. Both are true and neither belongs in the other's
 * place.
 */
export type Issuing = Drafting & {
  /** The word the document prints in front of `name`, so that it agrees with it. */
  label: IssuerLabel
  signature: SignatureImage | null
}

/**
 * Spends the number, freezes the amounts, starts the payment term.
 *
 * And stamps the signature, which is the one part of the issuing party not settled until
 * here: the person who prepared the draft and the person who issues it need not be the
 * same, and it is the second one who signs. Until then the draft carries none. The rest of
 * the party is frozen as the draft carries it.
 *
 * The label is settled here for the same reason and in the same movement as the name it
 * modifies — one datum in two fields, so the sheet can never print a word that disagrees
 * with the person under it.
 */
export function applyIssue(invoice: Invoice, issuing: Issuing, number: string): Invoice {
  return {
    ...invoice,
    /* No number in the detail: a history line carries only what cannot be read off the
       document, and this one stands in the heading, the breadcrumb and the address, and never
       changes. Issuing does not alter the number, it assigns it. */
    history: withEvent(invoice, 'issued', issuing.actor),
    issuedBy: issuing.name,
    issuer: { ...invoice.issuer, signature: issuing.signature },
    issuerLabel: issuing.label,
    number,
    status: 'issued',
  }
}

export type CorrectionDraft = {
  /** The press this answers — see {@link ActKey}. */
  actKey: ActKey
  /** What the correction moves the invoice by: below zero lowers it, above zero raises it. */
  change: Hellers
  /** When an increase falls due — the form's own field (`7o`). Ignored on a decrease, which has none. */
  dueDate: Temporal.PlainDate | null
  issueDate: Temporal.PlainDate
  reason: string
}

/** The same split as `assertIssuable`: refuse before the `ODD` run moves. */
export function assertCorrectable(invoice: Invoice, correction: CorrectionDraft): void {
  if (invoice.status === 'draft') {
    throw repositoryError('Ke konceptu nelze vystavit opravný doklad — nejdřív ho vystavte.')
  }
  if (invoice.series === 'correction') {
    throw repositoryError('Opravný doklad nelze opravovat dalším opravným dokladem.')
  }
  if (correction.change === 0) {
    throw repositoryError('Částka opravy musí být kladná.', { field: 'amount' })
  }
  if (correction.change > 0) {
    if (correction.dueDate === null) {
      throw repositoryError('Vyplňte datum splatnosti ve tvaru dd.mm.rrrr.', { field: 'dueDate' })
    }
    if (Temporal.PlainDate.compare(correction.dueDate, correction.issueDate) < 0) {
      throw repositoryError('Datum splatnosti nemůže předcházet datu vystavení.', {
        field: 'dueDate',
      })
    }
  }
  if (correction.reason.trim() === '') {
    throw repositoryError('Vyplňte důvod opravy — skládá se z něj věta na dokladu.', {
      field: 'reason',
    })
  }
}

/**
 * A corrective tax document against an issued invoice.
 *
 * Created already issued: there is no draft stage, because the thing it corrects is
 * already in somebody's hands.
 */
export function buildCorrection(
  invoice: Invoice,
  correction: CorrectionDraft,
  issuing: Issuing,
  id: InvoiceId,
  number: string,
): Invoice {
  /*
   * The parties are copied from the original rather than read afresh: this document
   * corrects that one, so it has to name the same two sides even if the customer has
   * moved since. The signature is the exception, because it is not one of the sides —
   * it is whoever is issuing this document today, and the name and the label beside it
   * come from the same person for the same reason. The single line carries the reason,
   * which is why the dialog insists on one.
   */
  let isIncrease = correction.change > 0
  let item = {
    description: correction.reason.trim(),
    position: 1,
    quantity: 1,
    total: correction.change,
    unit: 'ks',
    unitPrice: correction.change,
  }

  return {
    // Stamped on the document rather than on the one it corrects: the act inserts a row, so
    // this is the only place a repeat of it can be recognised from.
    actKey: correction.actKey,
    cancelledOn: null,
    corrects: { id: invoice.id, number: invoice.number ?? '' },
    // The correction is billed under the order the original was, because it is the same
    // agreement being put right rather than new work.
    orderNumber: invoice.orderNumber,
    // Nothing to round: a corrective document states the amount outright rather than
    // summing lines, so rounding it again would move a figure somebody chose.
    rounding: 'none' as const,
    /* A decrease carries the original's: the money goes back the way it came, and the paper
       goes back the way the paper went. An increase is always a transfer — *Při předání* is a
       moment that has passed, and the extra is billed weeks later by e-mail (`7o`). */
    payment: isIncrease ? 'bank' : invoice.payment,
    customer: { ...invoice.customer },
    customerId: invoice.customerId,
    delivery: invoice.delivery,
    deliveryEmail: invoice.deliveryEmail,
    /* An increase falls due on the day the form gave, counted from its own issue date rather
       than inherited — the invoice's term has almost always run out by then (`7o`). Nothing is
       owed on a decrease, so its term is the day itself. */
    dueDate: isIncrease && correction.dueDate !== null ? correction.dueDate : correction.issueDate,
    /* No number at all, its own or the corrected invoice's: *K faktuře* stands in the Údaje
       card and in the list, so the line would carry nothing the screen does not. The same
       test as `applyIssue`'s, and it is a test of the line against the screen rather than
       against the lines around it. */
    history: [
      {
        amount: null,
        at: now(),
        by: issuing.actor,
        channel: null,
        detail: '',
        kind: 'issued',
        occurredOn: null,
        signer: null,
        versionNumber: null,
      },
    ],
    id,
    internalNote: '',
    issueDate: correction.issueDate,
    issuedBy: issuing.name,
    issuer: { ...invoice.issuer, signature: issuing.signature },
    issuerLabel: issuing.label,
    items: [item],
    note: '',
    number,
    payments: [],
    recurrenceId: null,
    reminders: 0,
    returnedForCorrection: null,
    undelivered: null,
    sentOn: null,
    sentVia: null,
    series: 'correction',
    status: 'issued',
    total: correction.change,
    printedOn: null,
    refund: null,
    writeOff: null,
    versions: [],
  }
}

/** The same act was done while its question stood open, and the first answer is the one kept. */
const ANSWER_NOT_SAVED = 'Vámi zadané datum a důvod se neuložily.'

/** The payment being edited was taken back in the meantime. */
export const PAYMENT_GONE = 'Platba, kterou upravujete, u dokladu už není.'

/** Cancels the document for good, and says why in its history. */
export function applyCancel(invoice: Invoice, reason: string, by: Author): Invoice {
  if (invoice.status === 'cancelled') {
    throw repositoryError(`${invoiceLabel(invoice)} už je stornovaná.`)
  }
  if (invoice.status === 'draft') {
    throw repositoryError('Koncept se nestornuje — smaže se.')
  }
  /* A storno would leave the recorded money standing on no document, so the payments go first.
     The storno's card says so before anything is pressed (`9h`); this sentence is for whatever
     reaches the store without passing that card. */
  if (hasConfirmedPayment(invoice)) {
    let named = invoice.series === 'correction' ? 'Opravný doklad' : 'Fakturu'
    throw repositoryError(
      `${named} ${invoice.number} zatím nelze stornovat. Nejdřív odeberte platby a pak znovu zvolte „Stornovat…“.`,
    )
  }

  if (reason.trim() === '') {
    throw repositoryError(CANCEL_REASON_MISSING, { field: 'reason' })
  }

  // The row and its number stay: an issued invoice is a tax document, so it is
  // cancelled, never deleted, and its number is never handed out again.
  return {
    ...invoice,
    cancelledOn: today(),
    history: withEvent(invoice, 'cancelled', by, reason.trim()),
    status: 'cancelled',
  }
}

/** A draft is discarded outright; anything issued is cancelled instead. */
export function assertDeletable(invoice: Invoice): void {
  if (invoice.status !== 'draft') {
    throw repositoryError(
      `${invoiceLabel(invoice)} je vystavená — smazat ji nelze, jde jen stornovat.`,
    )
  }
}

/**
 * Records money that arrived — unless this same press already recorded it.
 *
 * ## The repeat is recognised before the state is looked at
 *
 * The act happened and its answer was the redirect, so what the document did afterwards is not
 * this press's business. Checking the state first could answer a second press of a payment that
 * is sitting on the invoice with a refusal about a state that press never met. The acts below run
 * the check first for the same reason.
 */
export function applyPayment(
  invoice: Invoice,
  payment: PaymentDraft,
  by: Author,
  id: PaymentId,
): Invoice {
  if (wasPressed(invoice, payment.actKey)) return invoice

  if (invoice.status === 'cancelled') {
    throw repositoryError(`${invoiceLabel(invoice)} je stornovaná, platbu k ní zapsat nelze.`)
  }
  if (invoice.status === 'draft') {
    throw repositoryError('Ke konceptu nelze zapsat platbu — nejdřív ho vystavte.')
  }
  if (!(payment.amount > 0)) {
    throw repositoryError('Částka platby musí být kladná.', { field: 'amount' })
  }

  let stored: Payment = { ...payment, confirmed: true, id }

  /* The sentence names the payment and the detail says how it came — the figure travels as
     a figure so the card can set *Platba 45 000 Kč — převodem*. The word is the one prose
     uses, not the one the form offers: a history line is a sentence. */
  let paid: Invoice = {
    ...invoice,
    history: withEvent(invoice, 'paid', by, paymentMethodInSentence(stored.method), {
      amount: stored.amount,
    }),
    payments: [...invoice.payments, stored],
  }
  if (invoice.writeOff === null) return paid

  /* Money that arrived is the one fact, and taking the write-off back is paperwork the app does
     for it (`7f`). The line lands after the payment that caused it and carries what was written
     off, which is what was outstanding before this payment. */
  return {
    ...paid,
    history: withEvent(paid, 'restored', by, '', { amount: amountOutstanding(invoice) }),
    writeOff: null,
  }
}

export function applyPaymentReversal(invoice: Invoice, by: Author): Invoice {
  if (invoice.payments.length === 0) {
    throw repositoryError(`U ${invoiceLabel(invoice).toLowerCase()} není zapsaná žádná platba.`)
  }

  // The document's own status never moved when the money came in, so there is
  // nothing to put back — dropping the payments is the whole reversal.
  return {
    ...invoice,
    /* The figure is what was taken back, and after this the payments are gone — so the
       entry is the only place it is still written down. */
    history: withEvent(invoice, 'unpaid', by, '', { amount: settledTotal(invoice.payments) }),
    payments: [],
  }
}

/**
 * Rewrites one payment where it stands and leaves every other one alone — `7g`'s card in its
 * edit mode.
 *
 * The payment keeps its id and its place among the others, and takes the press's key in place of
 * the one that recorded it: the key is how a repeat is recognised, and the payment is the only
 * record this act leaves apart from its history line. A press that changes nothing writes no line,
 * the way re-saving an untouched invoice form does not.
 *
 * The state is not touched because it is not stored — it is read off the money again.
 */
export function applyPaymentUpdate(
  invoice: Invoice,
  paymentId: PaymentId,
  draft: PaymentDraft,
  by: Author,
): Invoice {
  if (wasPressed(invoice, draft.actKey)) return invoice

  if (invoice.status === 'cancelled') {
    throw repositoryError(`${invoiceLabel(invoice)} je stornovaná, platbu u ní upravit nelze.`)
  }
  let payment = invoice.payments.find((candidate) => candidate.id === paymentId)
  if (payment === undefined) {
    throw repositoryError(PAYMENT_GONE)
  }
  if (!(draft.amount > 0)) {
    throw repositoryError('Částka platby musí být kladná.', { field: 'amount' })
  }

  let change = describePaymentChange(payment, draft)
  if (change === null) return invoice

  let updated: Payment = {
    ...payment,
    actKey: draft.actKey,
    amount: draft.amount,
    method: draft.method,
    on: draft.on,
  }

  return {
    ...invoice,
    history: withEvent(invoice, 'payment-edited', by, change.detail, { amount: change.amount }),
    payments: invoice.payments.map((candidate) =>
      candidate.id === paymentId ? updated : candidate,
    ),
  }
}

/**
 * Takes one payment back — the word at the foot of the same card.
 *
 * **A payment that is not there is answered as removed.** The press's key cannot recognise a
 * repeat here, because the only place it could be kept is the payment it takes away; what is left
 * to go by is that the state the press asked for already holds. `removePayments` is the other act,
 * the one that drops all of them.
 */
export function applyPaymentRemoval(invoice: Invoice, paymentId: PaymentId, by: Author): Invoice {
  let payment = invoice.payments.find((candidate) => candidate.id === paymentId)
  if (payment === undefined) return invoice

  if (invoice.status === 'cancelled') {
    throw repositoryError(`${invoiceLabel(invoice)} je stornovaná, platbu z ní odebrat nelze.`)
  }

  /* The line is in the shape of the payment's own, so the two read as one thing seen from both
     sides: *Odebrána platba 4 500 Kč — převodem*. */
  return {
    ...invoice,
    history: withEvent(invoice, 'payment-removed', by, paymentMethodInSentence(payment.method), {
      amount: payment.amount,
    }),
    payments: invoice.payments.filter((candidate) => candidate.id !== paymentId),
  }
}

/**
 * Files a rendered PDF as the next version of the document.
 *
 * ## Idempotent on the draft's id, deliberately
 *
 * A draft is one render. Appending it a second time would invent a version 2 that nobody was
 * ever sent — and since `5c` shows version numbers to the customer ("version 1 went out on
 * 9 Jul"), an invented one is not a cosmetic problem. A repeated call of the render itself is
 * settled before this, by its own key (`document-filing.ts`).
 *
 * ## Why a draft is refused
 *
 * `7a` puts the render inside issuing: *"Issuing is an accounting act — it assigns a
 * number, locks the amounts, creates the PDF."* A draft has no number, so a PDF filed
 * against one could not be named, could not be found in the year folder, and would
 * describe amounts still free to change.
 *
 * ## What the snapshot leaves out
 *
 * The versions filed before this one. They are rows of their own, and each would bring the
 * versions before it, so the size would double with every filing.
 */
export function applyDocumentVersion(
  invoice: Invoice,
  draft: DocumentVersionDraft,
  by: Author,
): Invoice {
  if (invoice.status === 'draft') {
    throw repositoryError('Koncept nemá PDF — nejdřív ho vystavte.')
  }
  if (invoice.versions.some((version) => version.id === draft.id)) return invoice

  let highest = invoice.versions.reduce(
    (top, documentVersion) => Math.max(top, documentVersion.versionNumber),
    0,
  )
  let versionNumber = highest + 1

  return {
    ...invoice,
    /* The file has its own version and its own hash, so it has its own creation, and a
       history able to say *verze 2* without ever having said version 1 existed is a gap in
       what the card's footer promises. The entry lands after the act that caused it, which
       the card — newest first — reads as the consequence standing above it. */
    history: withEvent(invoice, 'documentVersioned', by, '', { versionNumber }),
    versions: [
      ...invoice.versions,
      {
        ...draft,
        createdAt: now(),
        invoiceId: invoice.id,
        snapshot: { ...draft.snapshot, versions: [] },
        versionNumber,
      },
    ],
  }
}

/**
 * Files the document an issued invoice was left without, unless the invoice moved on while it was
 * rendered.
 *
 * A render takes seconds, and somebody may edit the invoice meanwhile. Their own document is filed
 * by the edit, so this one would become the newer version with the older content.
 */
export function applyMissingDocument(
  invoice: Invoice,
  draft: DocumentVersionDraft,
  by: Author,
): Invoice {
  let isMoved =
    invoice.status === 'cancelled' ||
    invoice.versions.length > 0 ||
    hasEditSinceFiled(invoice, draft.snapshot)
  return isMoved ? invoice : applyDocumentVersion(invoice, draft, by)
}

/**
 * The repair for a filed document that stopped being ours: the same data, rendered again,
 * as a **new** version.
 *
 * `8b`, revised 12 Aug 2026: *"Číslo verze jde o jedna výš — vzniká nová verze dokumentu, i
 * když soubor může vyjít identický; každá verze je jeden render s jedním hashem a nic se
 * v ní nepřepisuje."* The first draft of that answer kept the number and replaced the file
 * under it, and three things were wrong with it:
 *
 * - the hash of the old version is the **only** record that the file was tampered with, and
 *   a check that refuses a mismatch while erasing the evidence of it does not believe itself;
 * - `document_versions` is insert-only on purpose — *"the bytes it describes are already on
 *   Drive and already in somebody's hands"* — so a row with a new id and the same number is
 *   never written;
 * - "the customer is holding the same document" is not true at the moment this runs. The
 *   repair happens on the send screen, before anything has gone out — and where something
 *   *has*, a re-render is a different file anyway, because a PDF carries its creation time.
 *
 * So this is {@link applyDocumentVersion} plus a history entry, and the difference between
 * them is only that one is asked for by issuing and the other by a refusal.
 */
export function applyRefiledDocument(
  invoice: Invoice,
  draft: DocumentVersionDraft,
  by: Author,
): Invoice {
  if (currentVersion(invoice.versions) === null) {
    throw repositoryError('Faktura zatím nemá uložený dokument, který by šlo vystavit znovu.')
  }

  let filed = applyDocumentVersion(invoice, draft, by)
  /* Unchanged means the draft was already stored, and one render has one history entry. */
  if (filed === invoice) return invoice

  return {
    ...filed,
    /* Built from `invoice`, so this replaces the *Vytvořeno PDF* entry rather than following
       it: a version gets exactly one line, and the line is the one that names it. Here the
       new version is the act itself, and *Dokument vystaven znovu — verze 2 (PDF)* says so;
       at issuing the file is a by-product nothing else would mention, which is why that path
       keeps the entry `applyDocumentVersion` wrote. */
    history: withEvent(invoice, 'refiled', by, 'Uložený soubor neodpovídal vystavenému dokladu.', {
      versionNumber: currentVersion(filed.versions)?.versionNumber,
    }),
  }
}

/*
 * ## The recurrence plan
 *
 * Not a transition of an invoice, but the same kind of thing and here for the same
 * reason: the rules of switching a plan off, of editing it without losing its count, and
 * of what the scheduler writes on the day touch no table. Reading the plan, minting an id
 * and allocating a number stay in the store.
 */

/** Everything the form can get wrong, refused before a plan is written. */
export function assertRecurrencePlan(draft: RecurrencePlanDraft): void {
  if (draft.name.trim() === '') {
    throw repositoryError('Pojmenujte opakování — v seznamu se pozná podle názvu.')
  }
  if (draft.items.length === 0) {
    throw repositoryError('Opakování bez položek nedává smysl — přidejte aspoň jednu.')
  }
  // No check on the day of the month: it is `startsOn.day` now, and a PlainDate cannot
  // be the 0th or the 32nd of anything.
  if (draft.end.kind === 'after-count' && !(draft.end.count >= 1)) {
    throw repositoryError('Opakování musí vystavit aspoň jednu fakturu.')
  }
  if (
    draft.end.kind === 'on-date' &&
    Temporal.PlainDate.compare(draft.end.on, draft.startsOn) < 0
  ) {
    throw repositoryError('Opakování nemůže skončit dřív, než začne.')
  }
}

/** Positions survive whatever the form posted, the same way an invoice's items do. */
function positionedPlanItems(draft: RecurrencePlanDraft): RecurrenceItem[] {
  return draft.items.map((item, index) => ({ ...item, position: index + 1 }))
}

/**
 * A copy, so that nothing the caller still holds is part of the stored rule.
 *
 * The same reason `buildDraft` copies the billing party rather than keeping the one it
 * was handed: a small object passed in by reference is the easiest way for a caller to
 * silently rewrite a record it has already saved, and here that record is what decides
 * when the association stops invoicing somebody.
 */
function copiedEnd(end: RecurrenceEnd): RecurrenceEnd {
  return { ...end }
}

/** What stands on the first line of a draft the scheduler leaves: why it did not issue it. */
export function applyDraftReason(
  invoice: Invoice,
  { detail, signer }: { detail: string; signer: RefusedSigner | null },
): Invoice {
  let [created, ...rest] = invoice.history
  return created === undefined
    ? invoice
    : { ...invoice, history: [{ ...created, detail, signer }, ...rest] }
}

/**
 * Marks an invoice as the output of a plan.
 *
 * Separate from `buildRecurringDraft` because `InvoiceDraft` is what a *form* submits, and
 * no form can claim an invoice came from a standing order. The scheduler is the only
 * caller, which is exactly the point: this is not a field anybody can set by posting one.
 */
export function applyRecurrenceSource(invoice: Invoice, plan: RecurrencePlan): Invoice {
  return { ...invoice, recurrenceId: plan.id }
}

/** A plan as it stands the moment it is set up on `on`: running, and owing everything from then. */
export function buildRecurrencePlan(
  customerId: CustomerId,
  id: RecurrenceId,
  draft: RecurrencePlanDraft,
  by: PersonAuthor,
  on: Temporal.PlainDate,
): RecurrencePlan {
  assertRecurrencePlan(draft)
  let stamp = { at: now(), by }

  return {
    ...draft,
    created: stamp,
    customerId,
    end: copiedEnd(draft.end),
    ended: null,
    id,
    issued: 0,
    items: positionedPlanItems(draft),
    lastIssuedOn: null,
    owesFrom: on,
    paused: null,
    updated: stamp,
    waitingSince: null,
  }
}

/**
 * Writes the form over a plan that already exists.
 *
 * The counters and the pause survive: raising a price is not a reason for "zbývá 9 z 12"
 * to start again at twelve, and it is certainly not a reason for a plan somebody
 * deliberately switched off to start sending invoices again.
 *
 * Another schedule changes from which day the plan owes anything (`rescheduled`).
 */
export function applyRecurrencePlanEdit(
  plan: RecurrencePlan,
  draft: RecurrencePlanDraft,
  by: PersonAuthor,
  on: Temporal.PlainDate,
): RecurrencePlan {
  assertRecurrencePlan(draft)

  return {
    ...plan,
    ...draft,
    end: copiedEnd(draft.end),
    items: positionedPlanItems(draft),
    ...rescheduled(plan, draft, on),
    updated: { at: now(), by },
  }
}

/**
 * Switches the plan off, keeping it whole.
 *
 * *"Pozastavení není mazání: plán zůstane i s datem, kdy ho kdo vypnul."* Pausing an
 * already paused plan changes nothing rather than failing — a second click must not
 * rewrite the record of who stopped it first, which is the one thing this exists to keep.
 */
export function applyRecurrencePause(plan: RecurrencePlan, by: Author): RecurrencePlan {
  if (plan.ended !== null) {
    throw repositoryError('Opakování je ukončené — pozastavit už nejde.')
  }
  if (plan.paused !== null) return plan

  return { ...plan, paused: { at: now(), by } }
}

/**
 * Stops the plan for good, recording who and when.
 *
 * Idempotent for the same reason a pause is: ending twice must not rewrite the name of
 * whoever ended it first, and that name is the answer to the question this record exists
 * to answer months later.
 *
 * A paused plan can be ended — that is the ordinary route, somebody switches it off and
 * later decides it is over — and the pause is left where it is rather than cleared, so
 * the history keeps both steps.
 */
export function applyRecurrenceEnd(plan: RecurrencePlan, by: Author): RecurrencePlan {
  if (plan.ended !== null) return plan

  return { ...plan, ended: { at: now(), by } }
}

/**
 * Puts the plan back to work.
 *
 * Nothing is caught up: the plan owes from `on`, so the next invoice is the next scheduled one,
 * never the one the pause swallowed. The pause goes with whoever made it, so
 * whoever ended it stands as the one who last changed the plan.
 */
export function applyRecurrenceResume(
  plan: RecurrencePlan,
  by: PersonAuthor,
  on: Temporal.PlainDate,
): RecurrencePlan {
  // The whole point of the distinction the design draws: a pause is the reversible one.
  if (plan.ended !== null) {
    throw repositoryError('Ukončené opakování už nejde zapnout — založte nové.')
  }
  if (plan.paused === null) return plan

  return { ...plan, owesFrom: on, paused: null, updated: { at: now(), by } }
}

/** The plan after the scheduler has written the invoice for `on`. */
export function applyRecurrenceRun(plan: RecurrencePlan, on: Temporal.PlainDate): RecurrencePlan {
  return { ...plan, issued: plan.issued + 1, lastIssuedOn: on, waitingSince: null }
}

/**
 * The invoice the plan writes for `on`, as a draft the store then creates.
 *
 * Everything printable comes off the plan and the customer as they stand today — the
 * design is explicit that a copy of last year's invoice is the wrong source, because it
 * would keep the old price after the plan's was changed.
 */
export function buildRecurringDraft(
  plan: RecurrencePlan,
  customer: Customer,
  on: Temporal.PlainDate,
  settings: Settings,
): InvoiceDraft {
  return {
    customer: toBillingParty(customer),
    customerId: customer.id,
    delivery: toInvoiceDelivery(customer.delivery),
    deliveryEmail: customer.email,
    dueDate: on.add({ days: customer.dueDays ?? settings.invoice.dueDays }),
    issueDate: on,
    items: recurringItems(plan, on),
    // The note is per-document and nobody is there to write one.
    note: '',
    orderNumber: plan.orderNumber,
    payment: customer.payment,
    rounding: customer.rounding,
  }
}

export function applyReminder(
  invoice: Invoice,
  reminded: {
    /** As on `applySend`: what decides whether the day goes onto the entry. */
    isByHand: boolean
    on: Temporal.PlainDate
    to: string
    via: SendChannel
  },
  by: Author,
): Invoice {
  if (invoice.status !== 'sent' && invoice.status !== 'issued') {
    throw repositoryError('Upomínku lze poslat jen k vystavené nezaplacené faktuře.')
  }
  // Being settled no longer moves the status, so what is owed has to be asked about
  // separately — chasing money that already arrived is the worst e-mail this app
  // could send.
  if (isSettled(invoice)) {
    throw repositoryError(`${invoiceLabel(invoice)} je zaplacená, upomínku posílat netřeba.`)
  }

  return {
    ...invoice,
    history: withEvent(invoice, 'reminded', by, reminded.to, {
      channel: reminded.via,
      occurredOn: reminded.isByHand ? reminded.on : null,
    }),
    // A reminder that went out in an envelope is still a reminder: `8c` counts it, or the next
    // message the app sends would call itself the first.
    reminders: invoice.reminders + 1,
  }
}

/**
 * The day an issued invoice went to the print dialog — what `5d`'s *Vytištěno* band waits on.
 *
 * Written by issuing with the print landing and by nothing else: *Tisknout* on the preview is a
 * browser event the server never sees. Writes no history line, because printing is not an act on
 * the doklad (`5d`: *„Tisk se nikdy nepovažuje za doručení"*) — the line comes with the handover.
 *
 * The first date stays. A second write is a repeat of the same landing, and moving the date would
 * make the band say it was printed on a day it was not.
 */
export function applyPrinted(invoice: Invoice, on: Temporal.PlainDate): Invoice {
  if (invoice.status !== 'issued') {
    /* The tag is what the refusal can stand on: a doklad no longer in *K odeslání* may be sent,
       cancelled or anything else, and none of those says it is not waiting for a handover. */
    throw repositoryError(
      invoice.number === null
        ? 'Tisk nelze zaznamenat — koncept se nejdřív vystaví.'
        : `Tisk nelze zaznamenat — ${documentHeading(invoice).toLowerCase()} č. ${invoice.number} už nemá štítek „K odeslání“.`,
    )
  }
  if (invoice.printedOn !== null) return invoice

  return { ...invoice, printedOn: on }
}

export function applySend(
  invoice: Invoice,
  sent: {
    /**
     * Whether a person is telling the history this happened, rather than the app having
     * watched it.
     *
     * It is what puts `on` onto the entry — see `InvoiceEvent.occurredOn` — and it cannot be
     * guessed from the channel: *E-mailem odjinud* and the app's own send are both `email`,
     * and a hand-made record made today gives the same date the app would.
     */
    isByHand: boolean
    on: Temporal.PlainDate
    to: string
    via: SendChannel
    /**
     * Which document the customer was given, or null when none was filed.
     *
     * `5c` reads this back — *"Odesláno — verze 1 (PDF)"* in the history, and *"verze 1
     * odešla 9. 7."* in the correction banner — so it is a number rather than a phrase
     * spelled into `detail`, which would have to be parsed back out of Czech.
     *
     * Null is a real answer, not a gap: an invoice recorded as handed over by post may
     * predate any render, and claiming a version it never had would be worse than
     * admitting there is none.
     */
    versionNumber: number | null
  },
  by: Author,
): Invoice {
  if (invoice.status === 'draft') {
    throw repositoryError('Koncept nelze odeslat — nejdřív ho vystavte.')
  }
  if (invoice.status === 'cancelled') {
    throw repositoryError(`${invoiceLabel(invoice)} je stornovaná.`)
  }

  return {
    ...invoice,
    /* The address alone. The channel travels as a channel and the card reads it into the
       sentence — *Odesláno e-mailem — adresa · jméno* — which leaves the line one datum
       besides the actor and therefore one separator apiece. */
    history: withEvent(invoice, 'sent', by, sent.to, {
      channel: sent.via,
      occurredOn: sent.isByHand ? sent.on : null,
      versionNumber: sent.versionNumber,
    }),
    // Sending again is what finishes a correction, so the flag clears here rather
    // than on save: an unsent correction stays visible as one.
    returnedForCorrection: null,
    sentOn: sent.on,
    sentVia: sent.via,
    // The bounce was about an address that failed; this send went somewhere. Leaving
    // it would keep a red tag on a document that has just been delivered.
    undelivered: null,
    // A paid invoice that turns out to have been sent stays paid — recording the
    // send is bookkeeping, not a step backwards.
    status: 'sent',
  }
}

/**
 * Records that the e-mail carrying this invoice came back.
 *
 * `3b` shows the result as a tag of its own, red, with the reason underneath —
 * *"Nedoručeno · adresa neexistuje"*. The status does not move: the document is still
 * issued and still owed, and what changed is only that the customer never saw it.
 *
 * No history entry. The history is the design's list of things a **person** did to the
 * document, and a sweep of the mailbox is neither a person nor a decision — writing one
 * line per poll would bury the entries that are. The tag is the record, and the send
 * that eventually works writes the line that matters.
 *
 * Repeats are absorbed: sweeping the same mailbox again returns the same failure, and a
 * bounce that is already recorded is not news.
 */
/**
 * Points an already-sent invoice at a different address.
 *
 * The one thing on a locked document that may still change, and `8b` says why: the
 * e-mail address is **not on the document**. The frozen copy of the customer carries
 * their name, address and IČO — what is printed — and a delivery channel is none of
 * those. Changing it leaves the number, the figures and the filed PDF exactly as the
 * other side received them, which is the whole point of the lock.
 *
 * A draft is refused for the ordinary reason: it has an editable form of its own, and
 * this narrow door exists only because the wide one is shut.
 */
export function applyDeliveryAddress(invoice: Invoice, address: string, by: Author): Invoice {
  if (invoice.status === 'draft') {
    throw repositoryError('Koncept má adresu ve formuláři — tady se neopravuje.')
  }
  if (invoice.status === 'cancelled') {
    throw repositoryError(`${invoiceLabel(invoice)} je stornovaná.`)
  }

  let trimmed = address.trim()
  if (trimmed === '') {
    throw repositoryError('Vyplňte e‑mailovou adresu, na kterou se má faktura poslat.')
  }
  if (trimmed === invoice.deliveryEmail) return invoice

  return {
    ...invoice,
    deliveryEmail: trimmed,
    // Worth a line of its own: months later "kam se to posílalo" is answered by the
    // history, and an address that changed without a trace makes the earlier `sent`
    // entries look like they went somewhere they did not.
    history: withEvent(invoice, 'edited', by, `adresa pro odeslání → ${trimmed}`),
  }
}

export function applyUndelivered(
  invoice: Invoice,
  bounce: { at: Temporal.Instant; reason: string },
): Invoice {
  if (invoice.undelivered !== null) return invoice

  return { ...invoice, undelivered: { at: bounce.at, reason: bounce.reason } }
}

export function applyWriteOff(
  invoice: Invoice,
  writeOff: { actKey: ActKey; on: Temporal.PlainDate; reason: string },
  by: Author,
): Invoice {
  if (wasPressed(invoice, writeOff.actKey)) return invoice

  if (invoice.status === 'draft') {
    throw repositoryError('Koncept nelze odepsat — nikde se nepočítá.')
  }
  if (invoice.status === 'cancelled') {
    throw repositoryError(`${invoiceLabel(invoice)} je stornovaná, není co odepisovat.`)
  }
  if (isSettled(invoice)) {
    throw repositoryError(`${invoiceLabel(invoice)} je zaplacená, není co odepisovat.`)
  }
  /* The first write-off keeps its date and its reason. */
  if (invoice.writeOff !== null) {
    throw repositoryError(
      `${invoiceLabel(invoice)} už je odepsan${documentEnding(invoice)}. ${ANSWER_NOT_SAVED}`,
    )
  }
  if (writeOff.reason.trim() === '') {
    throw repositoryError('Vyberte důvod odpisu.', { field: 'reason' })
  }

  /* The amount and the reason both, because after *Vrátit odpis* the line is all that is left of
     it — `07 Vystavení a historie` → *Historie*: *„Odepsáno jako nedobytné — ⟨částka⟩, ⟨důvod⟩ · ⟨konatel⟩"*. */
  return {
    ...invoice,
    history: withEvent(invoice, 'written-off', by, writeOff.reason.trim(), {
      amount: amountOutstanding(invoice),
    }),
    writeOff: { actKey: writeOff.actKey, on: writeOff.on, reason: writeOff.reason.trim() },
  }
}

/**
 * Records that the money went back, which is what a corrective document is waiting for.
 *
 * `7m` asks for a date and nothing else, and the reasons are all on the document: the amount is
 * its own total — *„vrací se celý doklad"* — and the way the money travels is printed on it.
 * So this writes one field and one history line, and there is nothing here to get wrong twice.
 *
 * **No way back, deliberately.** A write-off is reversible and says so with *Vrátit odpis*; this
 * is not, because the money has left the account and a button promising otherwise would lie
 * (`7n`). A date entered by mistake is therefore refused rather than overwritten — the repair
 * for one is still an open question, and silently taking the second answer would destroy the
 * first without anybody being told. The refusal says as much, so nobody goes looking for the
 * edit; **if *Upravit vrácení…* is ever built, that sentence stops being true.**
 *
 * The refusals name the kind of document rather than going through {@link invoiceLabel}, which
 * reads *Faktura č. ODD20260003* — the one thing a corrective document is not. Each carries its
 * reason after an em dash where the bare refusal would not stand on its own, and none of them
 * ends in an instruction: the card has no second attempt to offer.
 */
export function applyRefund(
  invoice: Invoice,
  refund: { actKey: ActKey; on: Temporal.PlainDate },
  by: Author,
): Invoice {
  if (wasPressed(invoice, refund.actKey)) return invoice

  /* An increase is paid rather than refunded, so it refuses the act exactly as an invoice does. */
  if (correctionDirection(invoice) !== 'decrease') {
    throw repositoryError(
      'Vrácení peněz lze zapsat jen u opravného dokladu, který snižuje částku faktury.',
    )
  }
  if (invoice.status === 'cancelled') {
    throw repositoryError('Vrácení peněz nelze zapsat — opravný doklad je stornovaný.')
  }
  if (invoice.refund !== null) {
    throw repositoryError('Vrácení peněz už je zapsané a nelze ho upravit ani zrušit.')
  }

  return {
    ...invoice,
    /* The figure rides on the entry the way a payment's does, because `7n` prints it in the
       sentence — *Zapsáno vrácení 45 000 Kč*. The day the money moved is not in there: it is
       the doklad's own line under the tag, and the entry is stamped when it was written down. */
    history: withEvent(invoice, 'refunded', by, '', { amount: correctionSize(invoice) }),
    refund: { actKey: refund.actKey, on: refund.on },
  }
}

export function applyWriteOffReversal(invoice: Invoice, by: Author): Invoice {
  if (invoice.writeOff === null) {
    throw repositoryError(`${invoiceLabel(invoice)} není odepsaná.`)
  }

  return {
    ...invoice,
    /* Payments are untouched by the reversal, so what is outstanding is what was written off. */
    history: withEvent(invoice, 'restored', by, '', { amount: amountOutstanding(invoice) }),
    writeOff: null,
  }
}

export function applyReturnForCorrection(
  invoice: Invoice,
  returned: { actKey: ActKey; on: Temporal.PlainDate; reason: string },
  by: Author,
): Invoice {
  if (wasPressed(invoice, returned.actKey)) return invoice

  if (invoice.status !== 'sent') {
    throw repositoryError('Vrátit k opravě lze jen odeslanou fakturu.')
  }
  if (invoice.returnedForCorrection !== null) {
    throw repositoryError(`${invoiceLabel(invoice)} už je vrácená k opravě. ${ANSWER_NOT_SAVED}`)
  }
  /*
   * The design's reason, and it is a good one: a payment already sits against this
   * number in the bank, so editing the amount would break the match with the
   * statement. What that situation wants is a corrective document.
   */
  if (invoice.payments.length > 0) {
    throw repositoryError(
      `Na ${invoiceLabel(invoice).toLowerCase()} už sedí platba — opravte ji opravným dokladem, ne editací.`,
    )
  }
  if (returned.reason.trim() === '') {
    throw repositoryError(RETURN_REASON_MISSING, { field: 'reason' })
  }

  return {
    ...invoice,
    history: withEvent(invoice, 'returned', by, returned.reason.trim()),
    returnedForCorrection: {
      actKey: returned.actKey,
      on: returned.on,
      reason: returned.reason.trim(),
    },
  }
}

/**
 * The internal note, the one field editable in every state including paid.
 *
 * Returns the invoice untouched when nothing changed, so that opening and saving a
 * form does not litter the history with entries saying nothing happened.
 */
export function applyInternalNote(invoice: Invoice, note: string, by: Author): Invoice {
  if (invoice.internalNote === note) return invoice

  return {
    ...invoice,
    history: withEvent(invoice, 'edited', by, 'interní poznámka'),
    internalNote: note,
  }
}

/**
 * Saves an edit, as far as the document's state allows one.
 *
 * The guard is `editMode` rather than a status test of its own, deliberately. That
 * function is what the screens ask before they offer an edit at all, so writing the
 * rule twice would let the form and the store disagree — and they did: a sent
 * invoice returned for correction reports `recorded`, and a status test would still
 * have refused the save, which is exactly the case `returnForCorrection` exists to
 * allow.
 */
export function applyEdit(invoice: Invoice, draft: InvoiceDraft, by: Author): Invoice {
  if (invoice.status === 'cancelled') {
    throw repositoryError(`${invoiceLabel(invoice)} je stornovaná a nelze ji upravovat.`)
  }

  let mode = editMode(invoice)

  if (mode === 'locked' || isSettled(invoice)) {
    throw repositoryError(
      `${invoiceLabel(invoice)} už odešla odběrateli. Opravit ji lze jen stornem a novou fakturou.`,
    )
  }

  // A draft changes silently; anything already recorded says what moved, which is
  // the whole reason it may be edited at all.
  let change = mode === 'recorded' ? describeChanges(invoice, draft) : null
  let items = positioned(draft)

  return {
    ...invoice,
    customer: { ...draft.customer },
    customerId: draft.customerId,
    delivery: draft.delivery,
    deliveryEmail: draft.deliveryEmail,
    dueDate: draft.dueDate,
    history: change === null ? invoice.history : withEvent(invoice, 'edited', by, change),
    // The number and the issue date are what the sequence rests on. Neither moves
    // after issue, whatever the form posted.
    issueDate: mode === 'free' ? draft.issueDate : invoice.issueDate,
    items,
    note: draft.note,
    orderNumber: draft.orderNumber,
    payment: draft.payment,
    rounding: draft.rounding,
    total: roundTotal(sumItems(items), draft.rounding),
  }
}
