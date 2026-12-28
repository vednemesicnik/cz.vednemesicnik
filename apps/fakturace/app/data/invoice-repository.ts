import type { Account, AccountId, Actor, GoogleAccountProfile } from '../domain/account.ts'
import type { Customer, CustomerDraft, CustomerId, CustomerSummary } from '../domain/customer.ts'
import type { DocumentVersionDraft } from '../domain/document-version.ts'
import type {
  ActKey,
  Invoice,
  InvoiceDraft,
  InvoiceId,
  IssuerLabel,
  SendChannel,
  Settings,
  SignatureImage,
} from '../domain/invoice.ts'
import type { PaymentDraft, PaymentId } from '../domain/invoice.ts'
import type { Hellers } from '../domain/public/money.ts'
import type { RecurrenceId, RecurrencePlan, RecurrencePlanDraft } from '../domain/recurrence.ts'

/**
 * Everything the app needs from storage, and the seam a Google Sheets adapter
 * will drop into.
 *
 * Every method is async even though the in-memory implementation has nothing to
 * await. That is the point: the eventual adapter talks to Apps Script over HTTP,
 * and a synchronous interface would have to be rewritten at every call site the
 * day it arrives.
 *
 * Mutations return the resulting record rather than void, so a caller never has to
 * re-read to find out what it just wrote.
 *
 * ## Why the state transitions are methods
 *
 * There is no general `setStatus`. Issuing spends a number, sending records a
 * channel and an address, paying records a date — each writes different fields and
 * appends a different history entry, and each has its own rules about which state
 * it may be reached from. A single setter would push all of that into the callers,
 * where it would be reimplemented slightly differently every time.
 *
 * `by` is the display name of the signed-in editor, for the history. The two methods that
 * issue a document take an `Actor` instead: they need the account as well as the name,
 * because the signature that goes on the document is read from it.
 */
export type InvoiceRepository = {
  /** Marks an invoice cancelled. Its number stays reserved forever. */
  cancelInvoice(id: InvoiceId, by: string): Promise<Invoice>
  /** `by` is stamped into *Založeno*; the form never sends it, so it cannot send a lie. */
  createCustomer(draft: CustomerDraft, by: string): Promise<Customer>
  /** Stores a new draft. No number is allocated and nothing is signed — see `issueInvoice`. */
  createDraft(draft: InvoiceDraft, by: string): Promise<Invoice>
  /** Discards a draft outright. Only ever a draft: an issued invoice is cancelled. */
  deleteDraft(id: InvoiceId): Promise<void>
  /** Copies an invoice into a fresh draft, carrying nothing that was earned. */
  duplicateInvoice(id: InvoiceId, by: string): Promise<Invoice>
  /** The person behind a sign-in, with the signature they have uploaded. */
  getAccount(id: AccountId): Promise<Account | null>
  getCustomer(id: CustomerId): Promise<Customer | null>
  getInvoice(id: InvoiceId): Promise<Invoice | null>
  getSettings(): Promise<Settings>
  /**
   * Allocates the number, freezes the amounts, starts the payment term, stamps the
   * signature of the account issuing it.
   */
  issueInvoice(id: InvoiceId, by: Actor): Promise<Invoice>
  /**
   * Writes a corrective tax document against an issued invoice.
   *
   * Unlike an invoice there is no draft stage: the document it corrects is already
   * in somebody's hands, so the correction is issued outright and takes its number
   * from the `ODD` run straight away. Returns the new document, not the original.
   *
   * **Idempotent on `correction.actKey`**: a repeat of one press is answered with the
   * document that press already issued, no second number spent. Unlike the three acts
   * below, the key sits on the document the act created — see {@link ActKey}.
   */
  issueCorrection(
    id: InvoiceId,
    correction: {
      actKey: ActKey
      change: Hellers
      dueDate: Temporal.PlainDate | null
      issueDate: Temporal.PlainDate
      reason: string
    },
    by: Actor,
  ): Promise<Invoice>
  /** Every account, display-name order — for naming who signs for the association. */
  listAccounts(): Promise<Account[]>
  /** Not archived, name order — for the invoice form's picker. */
  listCustomers(): Promise<Customer[]>
  /** Every customer with its figures, for the customers page. */
  listCustomerSummaries(year: number, today: Temporal.PlainDate): Promise<CustomerSummary[]>
  /** Newest first. Drafts sort above everything, having no number. */
  listInvoices(year: number): Promise<Invoice[]>
  /**
   * Every invoice with a payment dated between the two days, both included, whatever year it
   * was issued in. Newest first. Which of its payments count is `paidBetween`'s to say.
   */
  listInvoicesPaidBetween(from: Temporal.PlainDate, to: Temporal.PlainDate): Promise<Invoice[]>
  /** Newest first, all years — the customer detail's history table. */
  listInvoicesForCustomer(id: CustomerId): Promise<Invoice[]>
  /**
   * The corrective documents issued against these invoices, whatever year they were issued in,
   * cancelled ones included — what an invoice shows about them is the caller's to decide. Across
   * years because a list shows one: an increase issued in January corrects a December invoice.
   */
  listCorrectionsFor(ids: readonly InvoiceId[]): Promise<Invoice[]>
  /** Years that have invoices, plus the current one, descending. */
  listYears(): Promise<number[]>
  /**
   * Records money that arrived. Appends — an invoice may be paid in parts.
   *
   * There is no `markPaid`: how much came and when are facts the store cannot guess,
   * and "paid" is what the sum of these turns out to be, not something set.
   *
   * **Idempotent on `payment.actKey`**, and the same holds for `writeOff` and
   * `returnForCorrection` below: a press whose answer was lost can be made again without
   * writing the money twice. See {@link ActKey}.
   */
  recordPayment(id: InvoiceId, payment: PaymentDraft, by: string): Promise<Invoice>
  /**
   * Drops every payment against the invoice — the design's "Vrátit mezi nezaplacené".
   *
   * All of them rather than the last one: the action exists for a payment that turns
   * out to be somebody else's, and leaving a part behind would be a stranger state
   * than the one being undone. One payment on its own is `removePayment`.
   */
  removePayments(id: InvoiceId, by: string): Promise<Invoice>
  /**
   * Rewrites one payment's day, amount and method, and leaves every other payment as it was —
   * its id and its place among them included. The state follows from the new sum.
   *
   * Idempotent on `payment.actKey`, which the payment keeps. A press that changes nothing
   * records nothing.
   */
  updatePayment(
    id: InvoiceId,
    paymentId: PaymentId,
    payment: PaymentDraft,
    by: string,
  ): Promise<Invoice>
  /**
   * Takes one payment back and leaves the others. Removing a payment that is already gone
   * returns the invoice unchanged, which is what makes a repeated press safe: the press's key
   * would have had to live on the payment it removed.
   */
  removePayment(id: InvoiceId, paymentId: PaymentId, by: string): Promise<Invoice>
  /**
   * Gives up on collecting, without touching the document.
   *
   * Deliberately separate from `cancelInvoice`: that voids the document, this only
   * stops chasing it. The number, the amount and the invoice itself all stand.
   *
   * Idempotent on `writeOff.actKey` — a repeat keeps the first press's date and reason.
   */
  writeOff(
    id: InvoiceId,
    writeOff: { actKey: ActKey; on: Temporal.PlainDate; reason: string },
    by: string,
  ): Promise<Invoice>
  /** Puts a written-off invoice back among the ones being chased. */
  reverseWriteOff(id: InvoiceId, by: string): Promise<Invoice>
  /**
   * Records that the money went back, which is the one thing a corrective document waits for.
   *
   * Only a corrective document has one, and only until it is recorded — after that the act is
   * refused rather than repeated, because there is no way back from it and the second answer
   * would erase the first. Idempotent on `refund.actKey`, as `writeOff` is.
   */
  recordRefund(
    id: InvoiceId,
    refund: { actKey: ActKey; on: Temporal.PlainDate },
    by: string,
  ): Promise<Invoice>
  /**
   * Records that the customer sent it back, which is what unlocks editing.
   *
   * A sent invoice is otherwise locked, so this is the one door into it — and it
   * takes a reason, because the covering sentence and the history entry are built
   * from it. `recordSent` closes the door again.
   *
   * Idempotent on `returned.actKey`, as `writeOff` is.
   */
  returnForCorrection(
    id: InvoiceId,
    returned: { actKey: ActKey; on: Temporal.PlainDate; reason: string },
    by: string,
  ): Promise<Invoice>
  /** Counts one more reminder against an overdue invoice. */
  recordReminder(
    id: InvoiceId,
    reminded: { isByHand: boolean; on: Temporal.PlainDate; to: string; via: SendChannel },
    by: string,
  ): Promise<Invoice>
  /**
   * Files a rendered PDF against the document, as the next version.
   *
   * Appends, never replaces: `5c` promises older versions stay downloadable, so a second
   * render of the same invoice is version 2 beside version 1 rather than on top of it.
   * The version number is assigned here, under the same lock that inserts the row — two
   * renders racing for number 2 is the document-number problem again, in miniature.
   *
   * **Idempotent on `draft.id`.** That id was the render's idempotency key, so a caller
   * that rendered, lost the response and tried again arrives with the same id and the
   * same file; storing it twice would invent a version that never existed. Calling again
   * returns the invoice unchanged.
   *
   * Writes *Vytvořeno PDF — verze N* to the history, without an actor: the file's creation
   * is a consequence of the act on the line below it — issuing, or a save that re-rendered —
   * and that line already names who did it.
   */
  recordDocumentVersion(id: InvoiceId, draft: DocumentVersionDraft, by: string): Promise<Invoice>
  /**
   * The same, for a document made again because the filed one no longer matched.
   *
   * Stores a **new** version exactly as `recordDocumentVersion` does — the number goes up,
   * the previous row and its wrong hash stay where they are (`8b`). What it adds is the
   * history entry: this render was not asked for by issuing but by a refused send, and a
   * doklad that gained a version for no visible reason would be a doklad nobody can
   * account for.
   *
   * Idempotent on `draft.id` for the same reason and with the same consequence: a retry
   * after a lost response writes neither a second version nor a second entry.
   */
  refileDocument(id: InvoiceId, draft: DocumentVersionDraft, by: string): Promise<Invoice>
  /** One standing order by its own id, or null when there is no such rule. */
  getRecurrencePlan(id: RecurrenceId): Promise<RecurrencePlan | null>
  /**
   * Every plan there is, in customer name order.
   *
   * For the catalogue's "Opakovaná" tag, which the design insists shows a literal date
   * — *"vystaví se 1. 8."*, never "přibližně" — because the scheduler runs inside this
   * application and therefore knows exactly when it will next fire.
   */
  listRecurrencePlans(): Promise<RecurrencePlan[]>
  /**
   * One customer's standing orders, in name order — the panel down the left of the
   * recurrence tab.
   *
   * A customer holds as many as they need: the design's own example bills the same school
   * for a club, a hall and a website on three different rhythms, and folding those into
   * one rule would mean one schedule and one price for all three.
   */
  listCustomerRecurrencePlans(id: CustomerId): Promise<RecurrencePlan[]>
  /** Starts a new standing order against a customer and mints its id. */
  createRecurrencePlan(id: CustomerId, draft: RecurrencePlanDraft): Promise<RecurrencePlan>
  /**
   * Writes the editor's form over a plan that already exists.
   *
   * Replaces the rule and nothing else. How many invoices the plan has already produced,
   * and the fact that somebody switched it off, are not the form's to send — see
   * `applyRecurrencePlanEdit`.
   */
  updateRecurrencePlan(id: RecurrenceId, draft: RecurrencePlanDraft): Promise<RecurrencePlan>
  /**
   * Switches the plan off without discarding it, recording who and when.
   *
   * *"Pozastavení není mazání."* Pausing is the reversible half; `endRecurrence` is the
   * other one, and neither of them removes the record — the question the design cares
   * about, why the invoices stopped, has no answer left once it is gone.
   */
  pauseRecurrence(id: RecurrenceId, by: string): Promise<RecurrencePlan>
  /** Puts a paused plan back to work. Nothing is back-filled for the months it missed. */
  resumeRecurrence(id: RecurrenceId): Promise<RecurrencePlan>
  /**
   * Stops the plan for good, recording who and when.
   *
   * The other half of the pair the design draws in one panel: *pozastaveno* keeps the plan
   * and can be switched back on, *ukončeno* is final and stays only as a record. Neither
   * removes the row — the invoices it wrote have to keep pointing somewhere.
   */
  endRecurrence(id: RecurrenceId, by: string): Promise<RecurrencePlan>
  /**
   * Throws away a rule that never did anything.
   *
   * Only a plan that has issued nothing: once it has written an invoice, the design keeps
   * it as the record of where that invoice came from, and the panel offers *Smazat
   * pravidlo* precisely for the one that "nikdy nic nevystavilo". A plan with a history
   * is ended, never deleted.
   */
  deleteRecurrencePlan(id: RecurrenceId): Promise<void>
  /**
   * One tick of the scheduler: writes the invoices due on `on`, and returns them.
   *
   * At most one per plan, dated the day it was due rather than the day the tick ran, and
   * idempotent — a second tick on the same day finds nothing outstanding. An issued
   * invoice comes back issued, with its number already spent; a plan set to leave a draft,
   * or one whose customer is missing billing details, comes back as a draft.
   *
   * ## Delivery is the caller's, and that is the design's own split
   *
   * `5d` issues through a split button — *"Vydat a odeslat"*, *"Vydat a vytisknout"*,
   * *"Vydat a stáhnout PDF"*, and plain *"Vydat"* that sends nothing. Issuing is one act
   * and delivery is a second one chosen beside it, which is exactly why this method
   * performs the first and not the second: a repository that sent mail would be the one
   * branch of that button hard-coded into storage.
   *
   * A plan set to issue is the *"Vydat a odeslat"* branch, so the caller delivers and then
   * calls `recordSent` — which is what keeps the history honest about what actually left
   * the building rather than what was merely attempted. The invoices to deliver are the
   * ones that come back `issued`: a plan that leaves drafts, and a customer missing
   * billing details, both come back as drafts and are both correctly left alone.
   */
  runDueRecurrences(on: Temporal.PlainDate): Promise<Invoice[]>
  /**
   * How many drafts would print something other than the current settings.
   *
   * Settings shows this so that changing the association's address does not silently
   * leave old drafts printing the old one. Counts drafts only — an issued document
   * is beyond reach by design.
   */
  countStaleDrafts(): Promise<number>
  /** Records that the invoice reached the customer, however it got there. */
  /**
   * Records that the e-mail carrying an invoice came back — see `applyUndelivered`.
   *
   * Written by the mailbox sweep rather than by a person, which is why it takes no
   * `by`: nobody did this, it merely became known. Repeats are absorbed, because
   * sweeping the same mailbox again returns the same failure.
   */
  /**
   * Points a sent invoice at a different address, without touching the document.
   *
   * The narrow exception to the edit lock — see `applyDeliveryAddress`. Used by the
   * resend window, which repairs a bounced address and sends again.
   */
  changeDeliveryAddress(id: InvoiceId, address: string, by: string): Promise<Invoice>
  recordUndelivered(
    id: InvoiceId,
    bounce: { at: Temporal.PlainDateTime; reason: string },
  ): Promise<Invoice>
  /**
   * Records that the invoice was issued with the print landing — see `applyPrinted`.
   *
   * Only while it is `issued`, and the first date stays.
   */
  recordPrinted(id: InvoiceId, on: Temporal.PlainDate): Promise<Invoice>
  recordSent(
    id: InvoiceId,
    sent: {
      /** Whether a person is recording it, rather than the app having sent it — see `applySend`. */
      isByHand: boolean
      on: Temporal.PlainDate
      to: string
      via: SendChannel
      /** The document version the customer was given — see `applySend`. */
      versionNumber: number | null
    },
    by: string,
  ): Promise<Invoice>
  /**
   * Re-copies the current settings onto every draft, and answers how many changed.
   *
   * The deliberate exception to "copied once, at creation". A draft has not been
   * issued, so nobody holds it and nothing is owed against it — but it would still
   * print stale details the day it is finally issued. This is an explicit act from
   * the settings screen, never automatic: the app offers, the person decides.
   *
   * Touches nothing but drafts, in any implementation, ever — and never their signatures,
   * which belong to whoever drafted them rather than to the settings being copied.
   */
  restampOpenDrafts(): Promise<number>
  /**
   * Stores the word a document issued by this account prints in front of the name.
   *
   * Its own method for the reason the signature has one: it belongs to a person, it is
   * written on its own screen, and nothing else on that screen may be rewritten with it.
   */
  saveAccountIssuerLabel(id: AccountId, issuerLabel: IssuerLabel): Promise<void>
  /**
   * Stores the signature an account signs with, or takes it off.
   *
   * Its own method rather than a field of `saveSettings`: the image has its own form and
   * its own route, so a failed text validation can never drop an upload and an upload can
   * never rewrite the association's data.
   */
  saveAccountSignature(id: AccountId, signature: SignatureImage | null): Promise<void>
  saveSettings(settings: Settings): Promise<Settings>
  /**
   * Takes a customer out of the pickers, and stops their standing order with them.
   *
   * Archiving pauses the plan, recording `by` as the one who did it. The design promises
   * this on three separate screens — *"Dvě opakovaná pravidla byla při archivaci
   * pozastavena"*, and then *"Vrácením z archivu se samy nerozjedou — pozastavené
   * pravidlo musíte zapnout"* — and both halves matter. Merely skipping archived
   * customers at tick time would satisfy the first sentence and break the second: the
   * plan would still read as running, and restoring the customer would quietly start
   * invoicing them again.
   *
   * **Restoring does not resume.** Switching a plan back on is a decision somebody makes
   * on purpose, which is the whole reason a pause carries a name and a date.
   */
  setCustomerArchived(id: CustomerId, archived: boolean, by: string): Promise<Customer>
  /** The one field editable in every state, including paid — it is never printed. */
  setInternalNote(id: InvoiceId, note: string, by: string): Promise<Invoice>
  /** `by` is stamped into *Změněno*, for the same reason `createCustomer` takes one. */
  updateCustomer(id: CustomerId, draft: CustomerDraft, by: string): Promise<Customer>
  /**
   * Throws away a customer nobody ever billed.
   *
   * Only one with no invoice and no rule — see `isDeletable`. Anything else is archived
   * instead, because its documents have to stay findable and its rules are the record of
   * where those documents came from. The refusal is here and not only on the screen: the
   * screen can be out of date by the time the button is pressed.
   */
  deleteCustomer(id: CustomerId): Promise<void>
  updateInvoice(id: InvoiceId, draft: InvoiceDraft, by: string): Promise<Invoice>
  /**
   * Creates the account behind a successful sign-in, or brings it up to date.
   *
   * Called only after the group has said yes, so it never decides anything — it records
   * somebody the app has already agreed to let in. Matched on `providerId` and on nothing
   * else, because Google's subject outlives the address: an editor renamed in Workspace
   * keeps one account instead of quietly starting a second, and an address handed to a new
   * colleague starts one instead of inheriting theirs.
   *
   * `when` stamps both the creation and the last sighting, so the two agree on the first
   * sign-in rather than differing by however long the clock was read twice.
   */
  upsertGoogleAccount(profile: GoogleAccountProfile, when: Temporal.PlainDateTime): Promise<Account>
}

/**
 * A refusal that has a named way out, for the few that do.
 *
 * Most refusals here are a sentence and a thing to go and do by hand — fix the address,
 * issue the document. `refile-document` is the exception the design drew an action for
 * (`8b`): a filed PDF that stopped matching what was issued is repaired by making it
 * again, and the banner carries the button.
 *
 * A field rather than a second kind of failure to catch: the literal union narrows exactly
 * as a guard of its own would, and cannot be typoed either.
 */
export type RepositoryRepair = 'refile-document'

/**
 * A failure the person filling the form should read: a missing invoice, an edit of a
 * cancelled one, a number that cannot be allocated.
 *
 * The message is Czech and user-facing. Anything that is genuinely a bug should throw a
 * plain `Error` instead and surface as a 500.
 *
 * **A real `Error`, made by a function.** The `Error` is load-bearing three times over: it
 * carries the stack that tells a bug from a refusal, it keeps `no-throw-literal` satisfied,
 * and a thrown plain object logs as `[object Object]` and prints nothing useful on an
 * unhandled rejection. The *function* is what the rest of the app is written in — every
 * other thing here that can fail answers with a value rather than with a constructor.
 */
export type RepositoryError = Error & {
  /**
   * The control the sentence is about, or null when it is about the document itself.
   *
   * `9g`: a refusal a field can fix stands under that field, and one about the state of the
   * doklad stands over the whole question. The rule knows which it is and the screen does
   * not, so the name travels with the sentence — whether the screen has such a control is
   * the screen's own question to answer (`questionAddresses` in `ui/invoice-questions.tsx`).
   */
  readonly field: string | null
  name: 'RepositoryError'
  /** The repair the screen may offer, or null when the person has to act themselves. */
  readonly repair: RepositoryRepair | null
}

/**
 * The two things a refusal may carry besides its sentence.
 *
 * Named rather than positional: they are independent — a rule about a field offers no
 * repair and the one repair there is names no field — and a second positional argument
 * would have every caller of the first pass `null` for the other.
 */
type RefusalDetail = { field?: string | null; repair?: RepositoryRepair | null }

export function repositoryError(
  message: string,
  { field = null, repair = null }: RefusalDetail = {},
): RepositoryError {
  return Object.assign(new Error(message), { field, name: 'RepositoryError' as const, repair })
}

/**
 * Whether a caught value is one of this app's refusals.
 *
 * The name rather than an identity. `instanceof` compares against the one constructor the
 * comparing module happens to hold, so a module loaded twice — two copies in a bundle, a
 * test reaching the same file through a different specifier — makes two of them, and a
 * refusal thrown by one stops being recognised by the other. A name is the same string
 * whichever copy wrote it.
 */
export function isRepositoryError(error: unknown): error is RepositoryError {
  return error instanceof Error && error.name === 'RepositoryError'
}
