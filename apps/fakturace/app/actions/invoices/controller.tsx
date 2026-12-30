import { isFormKey, newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import type { RemixNode } from 'remix/component'

import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import type { SignatureStore } from '../../data/signatures.server.ts'
import { isRepositoryError, repositoryError } from '../../data/invoice-repository.ts'
import { type Actor, authorOf } from '../../domain/person.ts'
import type { Customer } from '../../domain/customer.ts'
import { isReadyToInvoice, missingBillingDetails, toCustomerDraft } from '../../domain/customer.ts'
import { parseIsoDate, today } from '../../domain/dates.ts'
import { documentFileName } from '../../domain/document-name.ts'
import { currentVersion } from '../../domain/document-version.ts'
import { hasEditSinceFiled } from '../../domain/invoice-diff.ts'
import { renderInvoiceEmail, renderReminderEmail } from '../../domain/invoice-email.ts'
import {
  applyPickedCustomer,
  applyRegistryParty,
  buildInvoiceDraft,
  checkIco,
  checkInvoiceForm,
  isSupplierReadyToInvoice,
  createEmptyFormValues,
  createEmptyItem,
  hasErrors,
  listInvoiceFormProblems,
  listSaveBlockerProblems,
  type InvoiceFormErrors,
  type InvoiceFormProblem,
  type InvoiceFormValues,
  noErrors,
  readInvoiceForm,
  toFormValues,
} from '../../domain/invoice-form.ts'
import type { Recipients } from '../../domain/invoice-recipients.ts'
import { deliveryRecipients, keptCopies, recipientLine } from '../../domain/invoice-recipients.ts'
import type {
  ActKey,
  Invoice,
  InvoiceId,
  PaidPeriod,
  Payment,
  PaymentMethod,
  Settings,
} from '../../domain/invoice.ts'
import {
  CORRECTION_REASONS,
  hasPaymentQrCode,
  paidBetween,
  paidPeriod,
  parsePaymentMethod,
  resolvedReason,
  wasPressed,
  WRITE_OFF_REASONS,
} from '../../domain/invoice.ts'
import {
  amountOutstanding,
  awaitsHandover,
  editMode,
  invoiceState,
  isOutstanding,
  isSettled,
  offersPaidHandover,
  organisationName,
  outstandingAmount,
  parseSendChannel,
} from '../../domain/invoice.ts'
import type { Hellers } from '../../domain/public/money.ts'
import { parseAmount } from '../../domain/public/money.ts'
import type { RegistryNote } from '../../domain/public/registry.ts'
import { LOOKUP_REGISTRY_INTENT, registryNote } from '../../domain/public/registry.ts'
import { renderPaymentQrCodeDataUrl, renderPaymentQrCodeSvg } from '../../domain/qr-code.server.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Documents } from '../../middleware/documents.server.ts'
import { Mail } from '../../middleware/mail.server.ts'
import { AppOrigin } from '../../middleware/origin.server.ts'
import { Registry } from '../../middleware/registry.server.ts'
import { Repository } from '../../middleware/repository.server.ts'
import { Signatures } from '../../middleware/signatures.server.ts'
import type { Registry as BusinessRegistry } from '../../registry/registry.server.ts'
import { routes } from '../../routes.ts'
import { flashArrivalNotice } from '../../ui/arrival-banner/component.tsx'
import type { Refusal } from '../../ui/invoice-questions.tsx'
import { paymentQuestion, questionAddresses, questionFor } from '../../ui/invoice-questions.tsx'
import type { IssueLanding } from '../../ui/invoice-actions.ts'
import {
  AUTOSAVE_INTENT,
  ISSUE_INTENT,
  ISSUE_LANDING_FIELD,
  offersRemember,
  printHref,
  readIssueLanding,
  REMEMBER_ROW,
} from '../../ui/invoice-actions.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { invoicesMarkedPaid, invoicesSkipped } from '../../ui/public/plurals.ts'
import type { Question } from '../../ui/public/question.ts'
import { QuestionSurface } from '../../ui/question-surface/component.tsx'
import { flashToast } from '../../ui/toast.tsx'
import { notImplemented } from '../not-implemented.ts'
import type { CreditNoteRefusal } from './credit-note-page.tsx'
import { CreditNotePage, creditNoteAddresses } from './credit-note-page.tsx'
import { InvoiceDetailPage } from './detail/component.tsx'
import { InternalNoteRow } from './detail/internal-note-row.tsx'
import { attachmentDisposition, inlineDisposition } from './document-download.ts'
import { fileInvoiceDocument } from './document-filing.ts'
import { DocumentPanelError } from './document-panel.tsx'
import { deliverInvoice } from './invoice-delivery.ts'
import { renderInvoiceDocumentHtml, renderInvoiceSheetHtml } from './invoice-document.server.tsx'
import { InvoiceFormPage } from './invoice-form.tsx'
import type { InvoiceListFilter, InvoiceListSummary } from './invoice-list.tsx'
import { InvoiceListPage } from './invoice-list.tsx'
import { InvoicePreviewPage } from './invoice-preview.tsx'
import { ResendPage } from './resend-page.tsx'
import { flashSendDraft, sendDraftFrom, takeSendDraft } from './send-draft.server.ts'
import { SendPage } from './send-page.tsx'

const REMOVE_ITEM_PREFIX = 'remove-item:'

/** The form's `Náhled`, read by both handlers that save one. */
const SAVE_AND_PREVIEW = 'save-and-preview'

/**
 * The orders this customer has already been billed under, newest first.
 *
 * Their running rules first — those are the live agreements — then whatever appeared on
 * recent invoices, which catches the one-off orders no rule knows about. It is a list to
 * pick from, not a guess: nothing here gets prefilled.
 */
async function orderNumbersFor(
  repository: InvoiceRepository,
  customerId: string,
): Promise<string[]> {
  if (customerId === '') return []

  let [plans, invoices] = await Promise.all([
    repository.listCustomerRecurrencePlans(customerId),
    repository.listInvoicesForCustomer(customerId),
  ])

  let numbers = [
    ...plans.filter((plan) => plan.ended === null).map((plan) => plan.orderNumber),
    ...invoices.map((invoice) => invoice.orderNumber),
  ]

  return [...new Set(numbers.filter((number) => number !== ''))]
}

function readFilter(value: string | null): InvoiceListFilter {
  return value === 'drafts' || value === 'issued' || value === 'unpaid' ? value : 'all'
}

/**
 * Search covers the two things a person has in hand when they come looking: the
 * number on a document, and who it went to. Case- and accent-insensitive, so
 * "prikladov" finds "Příkladov" — `Intl.Collator` with `sensitivity: 'base'` is the
 * only thing in the platform that folds diacritics for a *substring* search
 * without hand-rolling a transliteration table.
 */
const SEARCH_COLLATOR = new Intl.Collator('cs', { sensitivity: 'base', usage: 'search' })

function includesLoosely(haystack: string, needle: string): boolean {
  let length = needle.length
  for (let start = 0; start + length <= haystack.length; start += 1) {
    if (SEARCH_COLLATOR.compare(haystack.slice(start, start + length), needle) === 0) return true
  }

  return false
}

function matchesQuery(invoice: Invoice, query: string): boolean {
  if (query === '') return true

  return (
    includesLoosely(invoice.number ?? '', query) || includesLoosely(invoice.customer.name, query)
  )
}

function matchesFilter(
  invoice: Invoice,
  filter: InvoiceListFilter,
  reference: Temporal.PlainDate,
): boolean {
  if (filter === 'drafts') return invoice.status === 'draft'
  if (filter === 'issued') return invoiceState(invoice, reference) === 'issued'
  if (filter === 'unpaid') return isOutstanding(invoice)
  return true
}

/**
 * The two figures above the table. Neither follows the filter or the search: they are the state
 * of the invoicing, and they must not move when someone types in the search box.
 *
 * They do not count the same thing. *Nezaplaceno* is the picked year's documents, still owed;
 * *Zaplaceno* is money, by the day it arrived and over the period `paidPeriod` names — so an
 * invoice listed below may be missing from it, and one it counts may be listed under another
 * year.
 */
function summarise(
  invoices: readonly Invoice[],
  paid: readonly Invoice[],
  period: PaidPeriod,
): InvoiceListSummary {
  let arrived = paidBetween(paid, period.from, period.to)
  let summary: InvoiceListSummary = {
    paidCount: arrived.count,
    paidMonth: period.month,
    paidTotal: arrived.total,
    unpaidCount: 0,
    unpaidTotal: 0,
  }

  for (let invoice of invoices) {
    if (!isOutstanding(invoice)) continue
    summary.unpaidCount += 1
    summary.unpaidTotal += invoice.total
  }

  return summary
}

/**
 * `message` for the routes where the invoice is there and the thing asked of it is not —
 * a 404 that says the doklad does not exist would send somebody looking for a row that
 * is on their screen.
 */
function notFound(message = 'Faktura neexistuje.'): Response {
  return new Response(message, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    status: 404,
  })
}

/** POST-redirect-GET, so a reload never re-submits and the back button behaves. */
function toDetail(invoice: Invoice): Response {
  return redirect(routes.invoices.detail.href({ id: invoice.id }), 303)
}

/**
 * What the six `GET`s on an act's address need, and nothing else.
 *
 * Structural rather than the controller's own context type, the way `loadRecurrence` and
 * `refuse` take theirs: it says which four entries these handlers touch, and it types the
 * helper without importing the whole middleware stack.
 */
type QuestionContext = {
  auth: { identity: LayoutEditor }
  get: (key: typeof Repository) => InvoiceRepository
  params: { id: string }
  render: (node: RemixNode, init?: ResponseInit) => Response
}

/**
 * The act's question, drawn on whichever surface asked for it.
 *
 * `10a` (90 Adresy a routování): *„táž cesta odpověď přijme (`POST`) i otázku vykreslí (`GET`)."*
 * The words are `questionFor`'s and the surface is `QuestionSurface`'s; what this adds is the
 * trail above them and the screen refusal comes back to.
 *
 * **The trail names the act by its confirm label**, which is the word the button carries:
 * *Faktury vydané / 20260014 / Stornovat*. The doklad is where *Zpět* goes, and it is the crumb
 * directly above, so the two say the same thing. `crumb` is passed rather than read off the
 * question, because a refusal about the document's state arrives with no confirm to name.
 *
 * **The key is minted here**, for every question rather than for the three acts that read it
 * back: this is the one place a drawing happens, and an act that comes to need one later is
 * already carrying it. What makes it work is that the card fetches this same address — so the
 * two surfaces get one key each without either of them knowing about it.
 */
async function drawQuestion(
  context: QuestionContext,
  invoice: Invoice,
  question: Question,
  crumb: string,
  init?: ResponseInit,
): Promise<Response> {
  let settings = await context.get(Repository).getSettings()
  let detail = routes.invoices.detail.href({ id: invoice.id })

  return context.render(
    <QuestionSurface
      breadcrumbs={[
        { href: routes.invoices.index.href(), label: 'Faktury vydané' },
        { href: detail, label: invoice.number ?? 'Koncept' },
        { label: crumb },
      ]}
      closeHref={detail}
      editor={context.auth.identity}
      orgName={organisationName(settings)}
      question={{ ...question, actKey: newKey() }}
      section="invoices"
    />,
    init,
  )
}

/**
 * The corrective document's form — the screen `7i` draws, on the way in and after a refusal.
 *
 * One helper for both because the two differ by a single argument: a fresh `actKey` is minted
 * per drawing, so the second press of a form that was answered once carries the key the store
 * already knows while a form drawn again is a new press.
 *
 * It is not `drawQuestion`'s neighbour by accident — it does the same job for the act that left
 * the questions on 12 Sep 2026 — but it shares none of its code: there is no surface to choose
 * between and no card to fetch, only a page.
 */
async function drawCreditNote(
  context: QuestionContext,
  invoice: Invoice,
  refusal?: CreditNoteRefusal,
  init?: ResponseInit,
): Promise<Response> {
  let settings = await context.get(Repository).getSettings()

  return context.render(
    <CreditNotePage
      actKey={newKey()}
      dueDate={today().add({ days: settings.invoice.dueDays })}
      editor={context.auth.identity}
      invoice={invoice}
      orgName={organisationName(settings)}
      refusal={refusal}
      today={today()}
    />,
    init,
  )
}

/**
 * A rule refused the act, and the form comes back with what was typed still in it.
 *
 * The shape is `9g`'s test asked of this screen — *„spravilo by to pole, které plocha má?"* — and
 * the screen answers it with its own list of controls rather than the cards': a sentence under
 * the control it names, or the page's banner with the primary gone.
 */
function refuseCreditNote(
  context: QuestionContext & { formData: FormData },
  invoice: Invoice,
  field: string | null,
  message: string,
): Promise<Response> {
  let refusal: CreditNoteRefusal = {
    field: creditNoteAddresses(field) ? field : null,
    message,
    submitted: context.formData,
  }

  return drawCreditNote(context, invoice, refusal, { status: 422 })
}

/**
 * The question as it is asked the first time.
 *
 * No `from`: the field says which of three screens an act was chosen on, and nobody chose this
 * one from a row — either they arrived at its address, or the browser is about to add it to the
 * confirmation itself (`ui/public/question-dialog.tsx`).
 *
 * Whether the act is *available* is not asked here. The `POST` is what refuses, so a question
 * about an invoice that cannot be cancelled reads the same as one opened over the doklad.
 */
async function askAboutInvoice(context: QuestionContext, action: string): Promise<Response> {
  let invoice = await context.get(Repository).getInvoice(context.params.id)
  if (invoice === null) return notFound()

  /* Unreachable while each route names one of the six, and kept because `questionFor` answers
     for any string: an act added to the route map and not to the six would otherwise render a
     page with no question on it. */
  let question = questionFor(action, invoice, today())
  if (question === null) return notFound('Tato akce u faktury neexistuje.')

  return drawQuestion(context, invoice, question, crumbOf(question))
}

/** The last crumb of a question's page: the act its address names. */
function crumbOf(question: Question): string {
  return question.crumb ?? question.confirmLabel ?? question.title
}

/**
 * What the reader is given back when the act was refused.
 *
 * `9g`, since 2 Sep 2026: *„odmítnutí se kreslí uvnitř karty"* — the card has no history entry
 * to walk back out of, so a whole page of apology would take the date, the amount and the note
 * with it. The question comes back with what was typed still in it, on whichever surface asked,
 * and the sentence lands in one of two places.
 *
 * **One question decides the shape, and it is `9g`'s:** *„spravilo by to pole, které karta
 * má?"* A refusal that names one leaves the pair of buttons and stands under that control,
 * because trying again is the point. Anything else is the state of the doklad: the banner over
 * the question, and the confirm goes — the question is dead, and a confirm that can never
 * succeed is the unreachable primary action refused on 20 Aug.
 *
 * The test is about the **card** and not about where the rule is written, so a refusal naming a
 * control this act does not draw takes the second shape however the server phrased it.
 */
async function refuseAct(
  context: QuestionContext & { formData: FormData },
  invoice: Invoice,
  action: string,
  field: string | null,
  message: string,
  asking: Asking = askingAbout(action, invoice),
): Promise<Response> {
  let refusal = { field, message, submitted: context.formData }
  let asked = asking(refusal)
  if (asked === null) return notFound('Tato akce u faktury neexistuje.')

  /* Read before the confirm can be taken away, because that is the word the crumb carries. */
  let crumb = crumbOf(asked)

  let question: Question = questionAddresses(action, field)
    ? asked
    : { ...asked, closeLabel: 'Zavřít', confirmLabel: undefined, post: undefined, problem: message }

  return drawQuestion(context, invoice, question, crumb, { status: 422 })
}

/**
 * Performs an act, and draws the question again where a rule refused it.
 *
 * Only `RepositoryError` is caught, which is every rule this app enforces and nothing else: it
 * carries a Czech sentence written for whoever is at the screen, and the name of the control
 * that sentence is about when it is about one. Anything else is a fault rather than an answer
 * and goes on to `catchProblems`.
 */
async function actOn(
  context: QuestionContext & { formData: FormData },
  invoice: Invoice,
  action: string,
  perform: (invoice: Invoice) => Promise<Response>,
  asking?: Asking,
): Promise<Response> {
  try {
    return await perform(invoice)
  } catch (error) {
    if (!isRepositoryError(error)) throw error

    return refuseAct(context, invoice, action, error.field, error.message, asking)
  }
}

/**
 * How a refused act's question is asked again, with the refusal in it.
 *
 * A function rather than the act's name because one act is not the invoice's: the card that edits
 * a payment needs the payment as well, and `questionFor` answers by name alone.
 */
type Asking = (refusal: Refusal) => Question | null

function askingAbout(action: string, invoice: Invoice): Asking {
  return (refusal) => questionFor(action, invoice, today(), refusal)
}

/** The payment an address names, when the invoice still has it. */
function paymentOf(invoice: Invoice, paymentId: string): Payment | null {
  return invoice.payments.find((payment) => payment.id === paymentId) ?? null
}

/**
 * What `7g`'s card answered, read the same way in both of its modes — or the control a refusal
 * stands under.
 *
 * `owed` is what *Celá částka* means. It is not read off the form, so a number left in the box
 * beside *Jiná částka* from a previous thought cannot win: the box counts only when that radio is
 * the one set.
 */
function readPaymentAnswer(
  formData: FormData,
  owed: Hellers,
):
  | { amount: Hellers; method: PaymentMethod; on: Temporal.PlainDate }
  | { field: 'amount' | 'paidOn'; message: string } {
  // The question always sends a date, prefilled; a form posted without one means today.
  let submitted = String(formData.get('paidOn') ?? '')
  let on = submitted === '' ? today() : parseIsoDate(submitted)
  if (on === null) return { field: 'paidOn', message: 'Vyplňte datum úhrady ve tvaru dd.mm.rrrr.' }

  let amount =
    formData.get('amountChoice') === 'other'
      ? parseAmount(String(formData.get('amount') ?? ''))
      : owed
  if (!(amount > 0)) return { field: 'amount', message: 'Zadejte částku platby, například 4 500.' }

  let method = parsePaymentMethod(String(formData.get('paymentMethod') ?? '')) ?? 'bank'

  return { amount, method, on }
}

/**
 * Which press this submission is, or nothing when the form carried no key.
 *
 * A value that is not a key the server makes counts as none, and the act is performed: CSRF
 * already decides who may post, and the key only tells a repeated press from a new one.
 */
function pressed(formData: FormData): ActKey {
  let key = formData.get('actKey')

  return isFormKey(key) ? key : null
}

/**
 * The sections a screen may say it came from.
 *
 * A whitelist and not a check for "somewhere in this app", because the value arrived through
 * the browser: an open redirect is the thing being refused, and a list of two is easier to be
 * right about than a rule. Both are sections that draw the row menu — the invoice list and a
 * customer's card (`Adresy a routování 10a`).
 */
const RETURNABLE_SECTIONS = ['/invoices/issued', '/customers/']

/**
 * Where an act performed from a row lands: the screen it was performed on.
 *
 * One panel and six dialogs are drawn on three screens and post to one address each, so the
 * address has to be told which — otherwise a payment written in the table carries the reader
 * off to the doklad, which is the one thing `3g` (20 Seznam faktur - akce v seznamu) exists in order not to
 * do. `fallback` is the answer when nothing says otherwise, and it is the doklad for
 * everything except the act that deletes the doklad.
 *
 * The value travelled through the browser, so it is not a redirect target until it has been
 * checked: our own origin and one of the sections above, or nothing. A path is enough to say
 * which screen somebody was on, and it cannot say *elsewhere*.
 */
function backFrom(
  from: FormDataEntryValue | null,
  invoice: Invoice,
  base: string,
  fallback?: string,
): Response {
  let otherwise = (): Response =>
    fallback === undefined ? toDetail(invoice) : redirect(fallback, 303)

  if (typeof from !== 'string') return otherwise()

  let here = new URL(base)
  let target = URL.parse(from, here)
  if (target === null || target.origin !== here.origin) return otherwise()

  let allowed = RETURNABLE_SECTIONS.some((section) => target.pathname.startsWith(section))
  if (!allowed) return otherwise()

  return redirect(target.pathname + target.search, 303)
}

/**
 * Where `Náhled` lands: the saved document's own preview.
 *
 * `Doklad 6d` — the screen shows a stored doklad and nothing else, which is what gives
 * it an address at all. The redirect is the whole of that guarantee: the sheet is drawn
 * by the GET below, from the row the save just wrote.
 */
function toPreview(invoice: Invoice): Response {
  return redirect(routes.invoices.preview.href({ id: invoice.id }), 303)
}

/**
 * What an autosave answers with: where the form posts from now on, and when the write landed.
 *
 * The address matters on a **new** invoice, whose first autosave creates the koncept — from then
 * on the form has an id and every later write, the buttons included, belongs to that row. Sending
 * it back is what keeps a second koncept from being created by the next press.
 *
 * The time comes from the write rather than from the record, because a koncept changes silently
 * and carries no *changed at* to read (`applyEdit`). The head draws it in the reader's own clock.
 */
function saved(id: InvoiceId): Response {
  return Response.json(
    { action: routes.invoices.update.href({ id }), savedAt: Temporal.Now.instant().toString() },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

/**
 * Where the issuing act puts the person, which is the only thing `5d`'s four differ in.
 *
 * *„Tlačítko vystaví a přistane tam, kde se akt dokončuje."* Not one of them performs the
 * delivery here: the e-mail is written on `8b`, where the text *„se přepisuje pro tuhle jednu
 * fakturu"*, and the print is a dialog the app can open and cannot watch — *„Tisk aplikace
 * nevidí."* A button whose one half sent and whose other half merely offered would teach that
 * the name of an act does not say what it does.
 *
 * `compose` and not `send`: the second is the POST that records what left, and a 303 onto it
 * would answer 405. And `pdf` does not redirect to the file, though that is the obvious move —
 * `document` answers with `attachmentDisposition`, so a browser downloads it without
 * navigating, which would leave the person on the form they pressed the button from rather
 * than on the doklad `5d` says they end up on. The detail starts the download instead.
 *
 * The query keys are their own, and the landing is the only thing they say: what an act asks
 * before it happens is a path of its own (`10a`), so nothing about a question is ever read off
 * this screen's address.
 */
function toLanding(landing: IssueLanding, invoice: Invoice): Response {
  let id = invoice.id

  if (landing === 'send') return redirect(routes.invoices.compose.href({ id }), 303)
  if (landing === 'print') return redirect(printHref(id), 303)
  if (landing === 'pdf') return redirect(`${routes.invoices.detail.href({ id })}?download=1`, 303)

  return toDetail(invoice)
}

/** The form back on screen after an act that saves nothing. */
type FormRedraw = {
  /** Only a refused act has any; the rest leave the fields as quiet as they were. */
  errors?: InvoiceFormErrors
  registry?: RegistryNote
  values: InvoiceFormValues
}

/**
 * Handles the buttons that put the form back on screen rather than saving it.
 *
 * Adding and removing a row is a server round trip: the browser posts the whole
 * form, the server changes the row set and re-renders with everything the user had
 * already typed still in place. No validation runs — the person is still filling the
 * form in and has not asked for it to be checked.
 *
 * Returns what to redraw, or `null` when the intent was one of the saves.
 */
async function applyNonSavingIntent(
  intent: string,
  values: InvoiceFormValues,
  customers: readonly Customer[],
  registry: BusinessRegistry,
): Promise<FormRedraw | null> {
  if (intent === 'pick-customer') {
    return { values: applyPickedCustomer(values, customers) }
  }

  if (intent === LOOKUP_REGISTRY_INTENT) {
    return await lookUpRegistry(values, registry)
  }

  if (intent === 'add-item') {
    return { values: { ...values, items: [...values.items, createEmptyItem()] } }
  }

  if (intent.startsWith(REMOVE_ITEM_PREFIX)) {
    let index = Number(intent.slice(REMOVE_ITEM_PREFIX.length))
    // The last row may go too: an empty table has its own way back, *+ První položka* (`9c/6`).
    return {
      values: { ...values, items: values.items.filter((_unused, position) => position !== index) },
    }
  }

  return null
}

/**
 * *Načíst z ARES* as a round trip — what runs when no island intercepted the press.
 *
 * An IČO that cannot be one is refused at its field and never sent: the press is the refused
 * act that lights the error (`9c`, 16 Sep 2026). Every answer after that renders its sentence
 * (`9c/5`), and only `found` writes anything, into the billing block alone.
 */
async function lookUpRegistry(
  values: InvoiceFormValues,
  registry: BusinessRegistry,
): Promise<FormRedraw> {
  let icoError = checkIco(values.customer.identificationNumber, { isRequired: true })
  if (icoError !== undefined) {
    let errors = noErrors()
    errors.customer.identificationNumber = icoError
    return { errors, values }
  }

  let lookup = await registry.lookup(values.customer.identificationNumber)

  return {
    registry: registryNote(lookup, values.customer.taxNumber),
    values: lookup.status === 'found' ? applyRegistryParty(values, lookup.party) : values,
  }
}

/**
 * Everything standing between this draft and its number.
 *
 * `Zpětná vazba 9g` asks the screen to announce in advance everything it knows from its own data —
 * *"chybějící adresa, prázdná faktura, storno"* — so both halves of the refusal are gathered
 * here rather than waiting to be discovered one press at a time. The invoice's own rules come
 * from the domain; the customer's completeness is a fact about *their card*, which is why the
 * sentence sends the reader there and not to this form.
 *
 * Read by both screens the draft has: the doklad takes the sentences, the form takes them with
 * their fields, and the two say the same thing because there is one list.
 */
function blockingIssue(
  invoice: Invoice,
  customer: Customer | null,
  settings: Settings,
): readonly InvoiceFormProblem[] {
  if (invoice.status !== 'draft') return []

  return blockingIssueValues(toFormValues(invoice), customer, settings)
}

/**
 * Which variant the panel's radios chose.
 *
 * A submission carrying no variant is one whose radios never reached the browser; the act then
 * does the least, which is what {@link readIssueLanding} falls back to.
 */
function chosenLanding(formData: FormData): IssueLanding {
  return readIssueLanding(String(formData.get(ISSUE_LANDING_FIELD) ?? ''))
}

/** Whether `5d`'s last panel row was ticked. */
function remembersDelivery(formData: FormData): boolean {
  return formData.get(REMEMBER_ROW.name) !== null
}

/**
 * Which of `5d`'s acts a form submission is asking for, or null where it is asking to save.
 *
 * Two fields rather than one, because the panel and the button are two controls: the button
 * says *this is the issuing act* and the panel's radios say *which one*.
 */
function issueIntent(intent: string, formData: FormData): IssueLanding | null {
  return intent === ISSUE_INTENT ? chosenLanding(formData) : null
}

/**
 * The accounting act, and then the landing — one function because `5d` says so.
 *
 * *„Účetní půlka je u všech čtyř aktů táž"*, and three callers now perform it: the doklad's own
 * `Vystavit a …`, and the form's when it saves and issues in one POST. A second copy of the
 * ordering below is how the four acts would come to file their documents differently.
 *
 * `7a`: *"Vystavení je účetní úkon — přiřadí číslo, zamkne částky, založí PDF."* The filing runs
 * after the number exists, because the document is named after it and carries it as the variable
 * symbol. That ordering has a consequence worth being plain about: a converter that is down
 * leaves an invoice which is genuinely issued and has no document yet, and the error says so
 * rather than pretending the whole act failed. The number is spent either way — it is a ledger
 * entry, not a reservation — and re-rendering is what fixes the missing file.
 */
async function performIssue(options: {
  customer: Customer | null
  identity: Actor
  invoice: Invoice
  landing: IssueLanding
  pdf: InvoicePdf
  remembers: boolean
  repository: InvoiceRepository
  signatures: SignatureStore
}): Promise<Response> {
  let { customer, identity, invoice, landing, pdf, remembers, repository, signatures } = options
  let by = authorOf(identity)

  let issued = await repository.issueInvoice(invoice.id, identity)

  /*
   * *„Zapisuje se až vystavením, spolu s fakturou"* — so it runs here and not when the box was
   * ticked, and never when the act was refused above. `offersRemember` is the same predicate the
   * panel drew the row under, asked a second time because a form can carry a field the screen
   * had no reason to draw.
   */
  if (remembers && customer !== null && offersRemember(issued.delivery, customer.delivery)) {
    await repository.updateCustomer(
      customer.id,
      { ...toCustomerDraft(customer), delivery: 'email' },
      by,
    )
  }

  let filed = await fileInvoiceDocument({
    by,
    invoice: issued,
    pdf,
    renderHtml: (printed) => renderInvoiceDocumentHtml(printed, signatures),
  })

  let recorded = await repository.recordDocumentVersion(issued.id, filed, by)

  /* The print landing is the one moment the app knows paper was asked for, and the only thing
     `5d`'s *Vytištěno* band may stand on — the dialog it opens is the browser's, and so is
     *Tisknout* on the preview. */
  if (landing === 'print') recorded = await repository.recordPrinted(issued.id, today())

  return toLanding(landing, recorded)
}

/**
 * The same list, asked of a form that may not have been written yet.
 *
 * `missingBeforeIssueProblems` is `checkInvoiceForm(toFormValues(invoice))` and nothing else,
 * so the check an invoice answers and the check a form answers were always the same check with
 * one of them reached through a stored row. Saying it once is what lets *Vystavit a …* refuse
 * an unsaved form **before** writing a draft nobody asked for — a refusal that arrived after
 * the write would leave a koncept behind every time somebody pressed the button too early.
 */
function blockingIssueValues(
  values: InvoiceFormValues,
  customer: Customer | null,
  settings: Settings,
): InvoiceFormProblem[] {
  let missing = listInvoiceFormProblems(checkInvoiceForm(values, settings))
  if (customer !== null && !isReadyToInvoice(customer)) {
    missing.push({
      anchor: { kind: 'customerRecord' },
      message: `Odběratel ${customer.name} nemá kompletní údaje — chybí ${missingBillingDetails(customer).join(', ')}.`,
    })
  }

  return missing
}

export default createController(routes.invoices, {
  middleware: [requireMember()],
  actions: {
    /*
     * The five questions, each at the address its answer posts to — see {@link askAboutInvoice}.
     * One line apiece, because what differs between them is the act's name and nothing else;
     * the words are `questionFor`'s and the trail is the helper's.
     *
     * A sixth stood here until 12 Sep 2026. It issues a document rather than changing one, so it
     * is a screen — `creditNote` below.
     */
    askCancel: (context) => askAboutInvoice(context, 'cancel'),
    askDiscard: (context) => askAboutInvoice(context, 'discard'),
    askMarkPaid: (context) => askAboutInvoice(context, 'mark-paid'),
    askRefund: (context) => askAboutInvoice(context, 'refund'),
    askReturnForCorrection: (context) => askAboutInvoice(context, 'return'),
    askWriteOff: (context) => askAboutInvoice(context, 'write-off'),

    /**
     * Marks every selected invoice paid, as of today.
     *
     * Only actions valid for any selection are offered, so there is no intersection
     * to compute and nothing irreversible to guard. Invoices the action cannot apply
     * to are skipped rather than failing the batch — a mixed selection is a normal
     * thing to have, not a mistake to punish.
     */
    async bulk(context) {
      let repository = context.get(Repository)
      let ids = context.formData.getAll('selected').map(String)
      let reference = today()

      let recorded = 0

      for (let id of ids) {
        let invoice = await repository.getInvoice(id)
        if (invoice === null || !isOutstanding(invoice)) continue

        // The bulk action means "the rest of it arrived today" — the dialog is where
        // a different amount or date gets said.
        await repository.recordPayment(
          id,
          {
            /* No question stood behind this one: the selection is the whole of what was
               confirmed, and there is no single press for a repeat to be of. */
            actKey: null,
            amount: amountOutstanding(invoice),
            method: 'bank',
            on: reference,
          },
          authorOf(context.auth.identity),
        )
        recorded += 1
      }

      /*
       * The tags on the list do change, so the *outcome* is visible — but not the
       * count, and a selection can contain rows this skips. "Two of the six you picked
       * were already settled" is the thing no row says.
       */
      flashToast(context, {
        message:
          recorded === ids.length
            ? invoicesMarkedPaid(recorded)
            : `${invoicesMarkedPaid(recorded)}, ${invoicesSkipped(ids.length - recorded)}`,
      })

      return redirect(routes.invoices.index.href(), 303)
    },

    async cancel(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      /* Money recorded since the plain storno card was drawn. The answer is the card `9h` draws
         for a settled invoice, with its way forward still pressable — the banner a refusal from
         the store gets would take that confirm away along with the storno's. */
      if (isSettled(invoice)) {
        let question = questionFor('cancel', invoice, today())
        if (question === null) return notFound()
        return drawQuestion(context, invoice, question, crumbOf(question), { status: 422 })
      }

      return actOn(context, invoice, 'cancel', async (cancelled) => {
        await repository.cancelInvoice(cancelled.id, authorOf(context.auth.identity))
        return backFrom(context.formData.get('from'), cancelled, context.request.url)
      })
    },

    async compose(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let [settings, customer] = await Promise.all([
        repository.getSettings(),
        invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
      ])

      let isReminder = context.url.searchParams.get('kind') === 'reminder'
      /* `8b`: the link on `7c`'s band names the act, so the screen it opens is already in the
         branch that performs it. Anything else opens where the screen has always opened. */
      let branch: 'record' | 'send' =
        context.url.searchParams.get('action') === 'record' ? 'record' : 'send'
      let message = isReminder
        ? renderReminderEmail(invoice, settings)
        : renderInvoiceEmail(invoice, settings)
      let copies = deliveryRecipients(invoice, customer, settings).copies
      let draft = takeSendDraft(context, invoice.id, isReminder)

      if (draft !== null) {
        let kept = new Set(draft.copies)
        message = {
          ...message,
          body: draft.body,
          subject: draft.subject,
          to: draft.to === '' ? message.to : draft.to,
        }
        copies = keptCopies(
          copies,
          copies.map((copy) => copy.address).filter((address) => !kept.has(address)),
        )
      }

      return context.render(
        <SendPage
          addressedTo={draft?.addressedTo}
          branch={branch}
          cardEmail={customer?.email ?? null}
          copies={copies}
          editor={context.auth.identity}
          invoice={invoice}
          isReminder={isReminder}
          message={message}
          orgName={organisationName(settings)}
          today={today()}
        />,
      )
    },

    async create(context) {
      let repository = context.get(Repository)
      let [settings, customers] = await Promise.all([
        repository.getSettings(),
        repository.listCustomers(),
      ])

      let values = readInvoiceForm(context.formData)
      let intent = String(context.formData.get('intent') ?? '')

      let redraw = await applyNonSavingIntent(intent, values, customers, context.get(Registry))

      if (redraw !== null) {
        return context.render(
          <InvoiceFormPage
            customers={customers}
            orderNumbers={await orderNumbersFor(repository, values.customerId)}
            editor={context.auth.identity}
            errors={redraw.errors ?? noErrors()}
            missing={[]}
            blockers={[]}
            phase="opened"
            orgName={organisationName(settings)}
            registry={redraw.registry}
            units={settings.units}
            values={redraw.values}
          />,
        )
      }

      /*
       * `9c`: *"Koncept se uloží i s chybami — vystavení je zamčené, dokud nejsou
       * opravené."* So the errors are collected and do not stop the save; what stops it is
       * only a value that cannot be a row at all, which is `buildInvoiceDraft`'s question.
       * The rest is `assertIssuable`'s, at the moment they are for.
       *
       * `Náhled` keeps the whole rule set, and `6d` states it as the exception it
       * is: *"náhled se otevře jen formuláři, který projde validací — neprojde-li, vrací se
       * souhrn chyb a neuloží se nic; koncept s chybami ukládá Uložit jako koncept."* The
       * screen it opens is a doklad, and one drawn out of holes is a doklad nobody holds.
       */
      let errors = checkInvoiceForm(values, settings)
      let draft = buildInvoiceDraft(values, settings)

      /*
       * The form writing itself, and the first write is what brings the koncept into being —
       * *„první zápis u nové faktury přichází s první zapsanou hodnotou"* (`5e`). It answers
       * before the refusal block below, because that block draws a screen and this caller is
       * not looking at one; the only thing that can stop it is a value that cannot be a row.
       */
      if (intent === AUTOSAVE_INTENT) {
        if (draft === null) return new Response(null, { status: 400 })

        let written = await repository.createDraft(draft, context.auth.identity)
        return saved(written.id)
      }

      /*
       * `5d`'s act, refused **before** anything is written. The doklad's own `Vystavit` can
       * refuse afterwards because the koncept it refuses for already exists; from an unsaved
       * form the same order would leave a draft behind on every press that came too early.
       */
      let landing = issueIntent(intent, context.formData)
      let picked = customers.find((customer) => customer.id === values.customerId) ?? null
      let refusals = landing === null ? [] : blockingIssueValues(values, picked, settings)

      if (
        draft === null ||
        (intent === SAVE_AND_PREVIEW && hasErrors(errors)) ||
        refusals.length > 0
      ) {
        return context.render(
          <InvoiceFormPage
            blockers={refusals.length > 0 ? refusals : listSaveBlockerProblems(values, settings)}
            customers={customers}
            orderNumbers={await orderNumbersFor(repository, values.customerId)}
            editor={context.auth.identity}
            errors={errors}
            missing={[]}
            phase={refusals.length > 0 ? 'refused-issue' : 'refused-save'}
            orgName={organisationName(settings)}
            units={settings.units}
            values={values}
          />,
          { status: 400 },
        )
      }

      let invoice = await repository.createDraft(draft, context.auth.identity)

      /* One POST that saves and issues, because a koncept is a koncept whether or not it has been saved — and the
         reason the draft is written first regardless: `issueInvoice` moves a stored row. */
      if (landing !== null) {
        return await performIssue({
          customer: picked,
          identity: context.auth.identity,
          invoice,
          landing,
          pdf: context.get(Documents),
          remembers: remembersDelivery(context.formData),
          repository,
          signatures: context.get(Signatures),
        })
      }

      /*
       * `Náhled` is one act and the button names it — the saving underneath is the machine's
       * and goes unmentioned (`5e`). The row above is that save; this is where it lands, and
       * the validation guard is what makes the promise keepable: a form that does not pass
       * never reaches the screen.
       */
      return intent === SAVE_AND_PREVIEW ? toPreview(invoice) : toDetail(invoice)
    },

    /** The form `7i` draws, on the invoice the corrective document will be issued against. */
    async creditNote(context) {
      let invoice = await context.get(Repository).getInvoice(context.params.id)
      if (invoice === null) return notFound()

      return drawCreditNote(context, invoice)
    },

    /**
     * Writes a corrective tax document and goes to it, not back to the invoice.
     *
     * The new document is the thing that was just created and the thing that has to
     * be checked and sent on, so landing on the original would hide the result of
     * the action behind a link.
     */
    async createCreditNote(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let reason = resolvedReason(
        CORRECTION_REASONS,
        String(context.formData.get('reason') ?? ''),
        String(context.formData.get('customReason') ?? ''),
      )
      if (reason === null) {
        return refuseCreditNote(
          context,
          invoice,
          'customReason',
          'Napište vlastní důvod — z volby Jiný důvod se popis položky nesloží.',
        )
      }
      let amount = parseAmount(String(context.formData.get('amount') ?? ''))

      let submitted = String(context.formData.get('issueDate') ?? '')
      let issueDate = submitted === '' ? today() : parseIsoDate(submitted)
      if (issueDate === null) {
        return refuseCreditNote(
          context,
          invoice,
          'issueDate',
          'Vyplňte datum vystavení ve tvaru dd.mm.rrrr.',
        )
      }

      /*
       * The readable half of `assertCorrectable`'s rule about the amount, said here so the
       * refusal reaches the screen as one a field can fix. `required` only keeps the box from
       * being empty; text that does not parse arrives as `0`, and a rule left to the
       * repository comes back as a dead form with the reason and the date gone.
       */
      if (!(amount > 0)) {
        return refuseCreditNote(context, invoice, 'amount', 'Částka opravy musí být kladná.')
      }

      let isIncrease = context.formData.get('direction') === 'increase'
      /* Read only for an increase: under *Snížit* the field is hidden but still submitted, and a
         decrease has no term to take from it. */
      let dueDate = null
      if (isIncrease) {
        dueDate = parseIsoDate(String(context.formData.get('dueDate') ?? ''))
        if (dueDate === null) {
          return refuseCreditNote(
            context,
            invoice,
            'dueDate',
            'Vyplňte datum splatnosti ve tvaru dd.mm.rrrr.',
          )
        }
      }

      let by = authorOf(context.auth.identity)
      let correction: Invoice

      try {
        correction = await repository.issueCorrection(
          invoice.id,
          /* The form asks for a size and a direction; the direction is the sign. */
          {
            actKey: pressed(context.formData),
            change: isIncrease ? amount : -amount,
            dueDate,
            issueDate,
            reason,
          },
          context.auth.identity,
        )
      } catch (error) {
        if (!isRepositoryError(error)) throw error

        return refuseCreditNote(context, invoice, error.field, error.message)
      }

      /*
       * The same ordering `performIssue` follows, and outside the `catch` above for the same
       * reason it gives: the number is spent and the document exists, so a converter that is
       * down must not come back as the form redrawn over a doklad that is already there. It
       * goes to `catchProblems`, and `refileDocument` is the repair.
       *
       * Only where nothing is filed yet. A second press of one form answers with the document
       * the first made, and filing again would hang version 2 on a doklad nobody
       * changed — while a press that follows a failed render still gets its PDF.
       */
      if (currentVersion(correction.versions) === null) {
        let filed = await fileInvoiceDocument({
          by,
          invoice: correction,
          pdf: context.get(Documents),
          renderHtml: (printed) => renderInvoiceDocumentHtml(printed, context.get(Signatures)),
        })
        correction = await repository.recordDocumentVersion(correction.id, filed, by)
      }

      /*
       * The document that was just issued, and no `from` to weigh against it. The field was
       * the card's — the island set it from the address underneath — and a screen has no
       * island, so there is nothing to come back to: `7j` is drawn as what this screen
       * produces, and it is where the reader wants to be.
       */
      return toDetail(correction)
    },

    /** Gives up on collecting, leaving the document exactly as it stands. */
    async writeOff(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let reason = resolvedReason(
        WRITE_OFF_REASONS,
        String(context.formData.get('reason') ?? ''),
        String(context.formData.get('customReason') ?? ''),
      )
      if (reason === null) {
        return refuseAct(
          context,
          invoice,
          'write-off',
          'customReason',
          'Napište vlastní důvod — z volby Jiný důvod se věta nesloží.',
        )
      }
      let submitted = String(context.formData.get('writtenOffOn') ?? '')
      let on = submitted === '' ? today() : parseIsoDate(submitted)
      if (on === null) {
        return refuseAct(
          context,
          invoice,
          'write-off',
          'writtenOffOn',
          'Vyplňte datum odpisu ve tvaru dd.mm.rrrr.',
        )
      }

      return actOn(context, invoice, 'write-off', async (written) => {
        await repository.writeOff(
          written.id,
          { actKey: pressed(context.formData), on, reason },
          authorOf(context.auth.identity),
        )
        return backFrom(context.formData.get('from'), written, context.request.url)
      })
    },

    /**
     * Records that the money went back, which is what takes the corrective document's addendum
     * off the invoice it corrects.
     *
     * `writeOff`'s shape, and the same division of labour: the date is parsed here so a
     * refusal about it reaches the field, and every rule about the document itself is
     * `applyRefund`'s.
     */
    async refund(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let submitted = String(context.formData.get('refundedOn') ?? '')
      let on = submitted === '' ? today() : parseIsoDate(submitted)
      if (on === null) {
        return refuseAct(
          context,
          invoice,
          'refund',
          'refundedOn',
          'Vyplňte datum vrácení peněz ve tvaru dd.mm.rrrr.',
        )
      }

      return actOn(context, invoice, 'refund', async (document) => {
        await repository.recordRefund(
          document.id,
          { actKey: pressed(context.formData), on },
          authorOf(context.auth.identity),
        )
        return backFrom(context.formData.get('from'), document, context.request.url)
      })
    },

    async restore(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      await repository.reverseWriteOff(invoice.id, authorOf(context.auth.identity))
      return toDetail(invoice)
    },

    /** Unlocks a sent invoice for editing, on the customer's say-so. */
    async returnForCorrection(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let reason = String(context.formData.get('reason') ?? '').trim()
      let submitted = String(context.formData.get('returnedOn') ?? '')
      let on = submitted === '' ? today() : parseIsoDate(submitted)
      if (on === null) {
        return refuseAct(
          context,
          invoice,
          'return',
          'returnedOn',
          'Vyplňte datum vrácení ve tvaru dd.mm.rrrr.',
        )
      }

      return actOn(context, invoice, 'return', async (returned) => {
        await repository.returnForCorrection(
          returned.id,
          { actKey: pressed(context.formData), on, reason },
          authorOf(context.auth.identity),
        )
        return backFrom(context.formData.get('from'), returned, context.request.url)
      })
    },

    async detail(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let [settings, customer, corrections] = await Promise.all([
        repository.getSettings(),
        invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
        repository.listCorrectionsFor([invoice.id]),
      ])
      let personNames = await repository.getPersonNames()

      return context.render(
        <InvoiceDetailPage
          corrections={corrections}
          customer={customer}
          downloadOnArrival={context.url.searchParams.get('download') === '1'}
          editor={context.auth.identity}
          invoice={invoice}
          missing={blockingIssue(invoice, customer, settings).map((problem) => problem.message)}
          orgName={organisationName(settings)}
          personNames={personNames}
          today={today()}
        />,
      )
    },

    async discard(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      return actOn(context, invoice, 'discard', async (draft) => {
        await repository.deleteDraft(draft.id)

        /*
         * The list comes back with the row simply gone, and an absence is not evidence —
         * this is exactly the case the toast exists for. No action on it: there is nothing
         * left to show, and `9g` makes the action optional for that reason.
         *
         * No number in the sentence, unlike the design's example: a draft has none. What
         * identifies it to the person who just deleted it is who it was for.
         */
        flashToast(context, { message: `Koncept pro ${draft.customer.name} smazán` })

        /* The one act whose fallback is not the doklad: it has just been deleted, so its
           address would answer 404. The list is where a draft's absence reads, filter and
           all — and with a script it is the one act that navigates, because the screen the
           card stood on has just ceased to exist (`10a`, *Rozhoduje adresa odpovědi*).
           The screen the act was chosen on is honoured for the same reason as everywhere
           else, **unless it is this doklad**: the browser names where the card stood, and
           where it stood is what has just gone. */
        let chosenOn = context.formData.get('from')
        let deleted = routes.invoices.detail.href({ id: draft.id })

        return backFrom(
          typeof chosenOn === 'string' && chosenOn.startsWith(deleted) ? null : chosenOn,
          draft,
          context.request.url,
          routes.invoices.index.href(),
        )
      })
    },

    async duplicate(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let copy = await repository.duplicateInvoice(invoice.id, context.auth.identity)
      return redirect(routes.invoices.edit.href({ id: copy.id }), 303)
    },

    async edit(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let [settings, customers, customer] = await Promise.all([
        repository.getSettings(),
        repository.listCustomers(),
        invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
      ])

      /*
       * The form says what the record says. *Upravit* is pressed from under the doklad's
       * band, and a screen that then drew nothing would answer the sentence that sent the
       * reader here with silence — *„pás patří záznamu a jde s ním na každou obrazovku, kde
       * ten záznam je"* (`9c/7`, 19. 8. 2026).
       *
       * `blockers` stays empty: nothing was refused, and the summary names an act.
       */
      let values = toFormValues(invoice)

      return context.render(
        <InvoiceFormPage
          customers={customers}
          orderNumbers={await orderNumbersFor(repository, invoice.customerId ?? '')}
          editor={context.auth.identity}
          errors={checkInvoiceForm(values, settings)}
          invoice={invoice}
          missing={blockingIssue(invoice, customer, settings)}
          blockers={[]}
          phase="opened"
          orgName={organisationName(settings)}
          units={settings.units}
          values={values}
        />,
      )
    },

    async index(context) {
      let repository = context.get(Repository)
      let reference = today()

      let [years, settings] = await Promise.all([repository.listYears(), repository.getSettings()])

      // An unknown or missing ?year falls back to the newest year that has data
      // rather than 404ing — the year filter is a view preference, not a resource.
      let requested = Number(context.url.searchParams.get('year'))
      let year = years.includes(requested) ? requested : (years[0] ?? reference.year)

      let filter = readFilter(context.url.searchParams.get('status'))
      let query = (context.url.searchParams.get('q') ?? '').trim()

      let period = paidPeriod(year, reference)
      let [all, paid] = await Promise.all([
        repository.listInvoices(year),
        repository.listInvoicesPaidBetween(period.from, period.to),
      ])
      let invoices = all.filter(
        (invoice) => matchesFilter(invoice, filter, reference) && matchesQuery(invoice, query),
      )
      let corrections = await repository.listCorrectionsFor(invoices.map((invoice) => invoice.id))

      return context.render(
        <InvoiceListPage
          corrections={corrections}
          editor={context.auth.identity}
          filter={filter}
          invoices={invoices}
          isSupplierReady={isSupplierReadyToInvoice(settings)}
          orgName={organisationName(settings)}
          query={query}
          summary={summarise(all, paid, period)}
          today={reference}
          totalForYear={all.length}
          year={year}
          years={years}
        />,
      )
    },

    /**
     * Spends the number and starts the payment term.
     *
     * The completeness check lives here rather than in the repository because it is
     * about the *customer record*, not the invoice: the design blocks issuing
     * against a half-filled customer, and the fix is on their card, not this form.
     */
    async issue(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let [settings, customer] = await Promise.all([
        repository.getSettings(),
        invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
      ])

      /*
       * `9g`: *"aplikace pak neblokuje ovladač předem, ale odmítne akci — a odmítnutí se
       * kreslí jako banner na překreslené obrazovce s rozdělanou prací."* So the refusal is
       * this doklad again with its band, not the problem page: the page is what
       * `catchProblems` is for, and its own docblock calls it the floor rather than the goal.
       *
       * The store refuses on the same rules regardless (`assertIssuable`), which is what
       * keeps the scheduler and any other caller from walking past this screen's answer.
       */
      let missing = blockingIssue(invoice, customer, settings)
      if (missing.length > 0) {
        return context.render(
          <InvoiceDetailPage
            corrections={[]}
            customer={customer}
            editor={context.auth.identity}
            invoice={invoice}
            missing={missing.map((problem) => problem.message)}
            orgName={organisationName(settings)}
            personNames={await repository.getPersonNames()}
            today={today()}
          />,
          { status: 422 },
        )
      }

      return await performIssue({
        customer,
        identity: context.auth.identity,
        invoice,
        landing: chosenLanding(context.formData),
        pdf: context.get(Documents),
        remembers: remembersDelivery(context.formData),
        repository,
        signatures: context.get(Signatures),
      })
    },

    /**
     * Makes the filed document again, as a **new** version, when the stored one stopped
     * matching what was issued.
     *
     * Reached only from the banner a refused send leaves behind (`8b`). Nothing about the
     * doklad changes — the frozen data are the data — so this is `issue`'s filing step
     * without the ledger half: no number is spent, no state moves, and the previous
     * version stays where it is with the hash that does not match. That row is the only
     * record that the file was tampered with, so keeping it is the point rather than an
     * omission.
     */
    async refileDocument(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let by = authorOf(context.auth.identity)
      let filed = await fileInvoiceDocument({
        by,
        invoice,
        pdf: context.get(Documents),
        renderHtml: (printed) => renderInvoiceDocumentHtml(printed, context.get(Signatures)),
      })

      await repository.refileDocument(invoice.id, filed, by)

      /* Back to the send screen rather than the doklad: the person was in the middle of
         sending, and the message they wrote goes back into the form. */
      let isReminder = context.formData.get('kind') === 'reminder'
      flashSendDraft(context, {
        ...sendDraftFrom(context.formData),
        invoiceId: invoice.id,
        isReminder,
      })

      return redirect(
        `${routes.invoices.compose.href({ id: invoice.id })}?kind=${isReminder ? 'reminder' : 'invoice'}`,
        303,
      )
    },

    async markPaid(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      /*
       * A press already answered is answered again the same way, without the form being read a
       * second time — and this act is the one that needs it said here rather than left to the
       * store. *Celá částka* means whatever is still outstanding, so once the lost press has
       * settled the invoice the amount below is nothing and the refusal *„Zadejte částku
       * platby"* stands under a payment that is sitting on the document. The other two acts
       * read nothing that their own first press moved, so their repeat reaches the store.
       */
      if (wasPressed(invoice, pressed(context.formData))) {
        return backFrom(context.formData.get('from'), invoice, context.request.url)
      }

      let answer = readPaymentAnswer(context.formData, amountOutstanding(invoice))
      if ('field' in answer) {
        return refuseAct(context, invoice, 'mark-paid', answer.field, answer.message)
      }

      return actOn(context, invoice, 'mark-paid', async (paid) => {
        await repository.recordPayment(
          paid.id,
          { actKey: pressed(context.formData), ...answer },
          authorOf(context.auth.identity),
        )
        return backFrom(context.formData.get('from'), paid, context.request.url)
      })
    },

    /*
     * From the menu, or as the answer of the card that refuses a storno on a settled invoice —
     * which is why it lands where the act was chosen, the way the card's other answers do.
     *
     * An invoice with nothing left to take back is answered as done rather than refused: that is
     * a second press whose first answer was lost, and the card tells whoever sees no answer to
     * press again.
     */
    async markUnpaid(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      if (invoice.payments.length > 0) {
        await repository.removePayments(invoice.id, authorOf(context.auth.identity))
      }
      return backFrom(context.formData.get('from'), invoice, context.request.url)
    },

    matchPayments: () => notImplemented('párování plateb z banky'),

    /*
     * One payment's card — `7g` in its edit mode, at the payment's own address. An address naming
     * a payment the invoice does not have is a page that does not exist.
     */
    async askEditPayment(context) {
      let invoice = await context.get(Repository).getInvoice(context.params.id)
      if (invoice === null) return notFound()
      let payment = paymentOf(invoice, context.params.paymentId)
      if (payment === null) return notFound()

      let question = paymentQuestion(invoice, payment, today())
      return drawQuestion(context, invoice, question, crumbOf(question))
    },

    async editPayment(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()
      let payment = paymentOf(invoice, context.params.paymentId)
      if (payment === null) return notFound()

      /* Before the form is read, as in `markPaid`: *Celá částka* is counted from the other
         payments, and a repeat of a press that already landed must not be refused over them. */
      if (wasPressed(invoice, pressed(context.formData))) {
        return backFrom(context.formData.get('from'), invoice, context.request.url)
      }

      let editing = payment
      let asking: Asking = (refusal) => paymentQuestion(invoice, editing, today(), refusal)
      let others = invoice.payments.filter((candidate) => candidate.id !== editing.id)
      let answer = readPaymentAnswer(context.formData, outstandingAmount(invoice.total, others))
      if ('field' in answer) {
        return refuseAct(context, invoice, 'edit-payment', answer.field, answer.message, asking)
      }

      return actOn(
        context,
        invoice,
        'edit-payment',
        async (current) => {
          await repository.updatePayment(
            current.id,
            editing.id,
            { actKey: pressed(context.formData), ...answer },
            authorOf(context.auth.identity),
          )
          return backFrom(context.formData.get('from'), current, context.request.url)
        },
        asking,
      )
    },

    /*
     * The word at the foot of the same card. No 404 for a payment that is gone: a repeated press
     * finds it gone, and the state it asked for holds — see `removePayment` on the repository.
     */
    async removePayment(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let payment = paymentOf(invoice, context.params.paymentId)
      let asking: Asking = (refusal) =>
        payment === null ? null : paymentQuestion(invoice, payment, today(), refusal)

      return actOn(
        context,
        invoice,
        'edit-payment',
        async (current) => {
          await repository.removePayment(
            current.id,
            context.params.paymentId,
            authorOf(context.auth.identity),
          )
          return backFrom(context.formData.get('from'), current, context.request.url)
        },
        asking,
      )
    },

    async new(context) {
      let repository = context.get(Repository)
      let [settings, customers] = await Promise.all([
        repository.getSettings(),
        repository.listCustomers(),
      ])

      // "Nová faktura" from a customer's page arrives with them already chosen.
      let requested = context.url.searchParams.get('customer')
      let customer: Customer | undefined =
        requested === null
          ? undefined
          : (customers.find((candidate) => candidate.id === requested) ?? undefined)

      return context.render(
        <InvoiceFormPage
          customers={customers}
          orderNumbers={await orderNumbersFor(repository, customer?.id ?? '')}
          editor={context.auth.identity}
          errors={noErrors()}
          missing={[]}
          orgName={organisationName(settings)}
          blockers={[]}
          phase="opened"
          units={settings.units}
          values={createEmptyFormValues(today(), settings, customer)}
        />,
      )
    },

    /**
     * The note's own region, which is what the doklad's frame asks for.
     *
     * The row and nothing around it: the answer is the content of a `<Frame>`, so a `Layout`
     * here would draw a second page inside the first. `renderToStream` gives a fragment with
     * no HTML root a `<head>` of its own for the `css()` it collected, so the row's styles
     * travel with it.
     */
    async note(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      return context.render(<InternalNoteRow invoice={invoice} />)
    },

    /**
     * Writes the note, and answers whoever asked in the terms they asked in.
     *
     * Two answers, the same pair `settings.preference` gives and for the same reason. The
     * panel's island has a region to reload and no use for a page, so it asks for JSON and
     * gets `204`. A submitted form has to land somewhere, and where it lands is the screen it
     * was written on — see {@link backFrom}.
     */
    async saveNote(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      await repository.setInternalNote(
        invoice.id,
        String(context.formData.get('internalNote') ?? ''),
        authorOf(context.auth.identity),
      )

      if (context.request.headers.get('Accept')?.includes('application/json') === true) {
        return new Response(null, { status: 204 })
      }

      return backFrom(context.formData.get('from'), invoice, context.request.url)
    },

    async preview(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      /* Only for the bar's `Zapamatovat` row, which is drawn against what the card says
         today — the invoice's own copy cannot answer whether the two still agree. */
      let customer =
        invoice.customerId === null ? null : await repository.getCustomer(invoice.customerId)

      return context.render(
        <InvoicePreviewPage
          customerDelivery={customer?.delivery ?? null}
          invoice={invoice}
          printOnArrival={context.url.searchParams.get('print') === '1'}
          sheetHtml={await renderInvoiceSheetHtml({
            invoice,
            // The screen shows what the PDF carries, so it asks the same predicate the
            // filed document does — see `hasPaymentQrCode`.
            qrCodeDataUrl: hasPaymentQrCode(invoice)
              ? await renderPaymentQrCodeDataUrl(invoice)
              : null,
          })}
          today={today()}
        />,
      )
    },

    /**
     * The filed document — kept, or looked at.
     *
     * The counterpart to `preview`, and `7k` is why they are two things rather than two
     * names for one: *"Náhled se kreslí z dat, Stáhnout PDF vydá uložený soubor."* This
     * one therefore has states the preview does not — a draft and an invoice whose
     * render failed have no file, and answer 404.
     *
     * `8b` splits the second of those again, into the menu's *Stáhnout PDF* and the send
     * screen's *Otevřít PDF*: the same bytes down the same path, one header apart. The
     * mode is a query parameter rather than a second route because nothing about the
     * resource differs — only what the browser is asked to do with it.
     *
     * **Failure answers in the shape of wherever the person is left standing** (`9g`,
     * *"Hláška patří tam, kde člověk stojí"*). A download navigates this panel away, so
     * its failure redirects back to the doklad and waits there as the banner `7k` draws.
     * An opened document leaves the send screen untouched in the previous panel, so its
     * failure is a page in the empty one — and, deliberately, a page with no way back
     * into the app.
     *
     * The bytes are proxied rather than linked. `fileUrl` points at Drive, where the
     * file belongs to the service account that filed it; a link would work for whoever
     * shares that account and silently fail for everybody else.
     */
    async document(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let inline = context.url.searchParams.get('mode') === 'inline'

      let documentVersion = currentVersion(invoice.versions)
      if (documentVersion === null) return notFound('Faktura zatím nemá uložený dokument.')

      let fetched = await context.get(Documents).fetchPdf(documentVersion.fileId)
      if (!fetched.ok) {
        if (inline) {
          /* 502 rather than the 422 the thrown refusal ends as: nothing here was refused
             by a rule, the service behind Drive did not answer. The status is invisible to
             the person either way, but the two are different failures and a log that calls
             them the same thing is a log that hides one. */
          return context.render(
            <DocumentPanelError
              href={context.url.pathname + context.url.search}
              number={invoice.number}
            />,
            { status: 502 },
          )
        }

        /* Back to the doklad with the banner waiting there, rather than a page that has
           taken the invoice away. The file is named from the invoice because `fetched.name`
           exists only on the answer that did not come — `documentFileName` is the name the
           filing used, so it is the one the person would have received. */
        flashArrivalNotice(context, {
          href: context.url.pathname + context.url.search,
          label: 'Zkusit znovu',
          message: `Soubor ${documentFileName(invoice)} se nepodařilo stáhnout.`,
        })

        return toDetail(invoice)
      }

      return new Response(Buffer.from(fetched.bytes, 'base64'), {
        headers: {
          'Cache-Control': 'private, no-store',
          'Content-Disposition': inline
            ? inlineDisposition(fetched.name)
            : attachmentDisposition(fetched.name),
          'Content-Type': fetched.contentType,
          'X-Content-Type-Options': 'nosniff',
        },
      })
    },

    /**
     * The QR code on its own, as SVG, for showing in the app. The printable
     * invoice embeds a PNG `data:` URI instead — see qr-code.server.ts.
     */
    async qrCode(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null || invoice.number === null) return notFound()

      return new Response(await renderPaymentQrCodeSvg(invoice), {
        headers: {
          // The payment never changes once the invoice is issued, and the URL
          // carries the id, so this is safe to cache hard.
          'Cache-Control': 'private, max-age=3600',
          'Content-Type': 'image/svg+xml; charset=utf-8',
        },
      })
    },

    async remind(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      await repository.recordReminder(
        invoice.id,
        { isByHand: false, on: today(), to: invoice.deliveryEmail, via: 'email' },
        authorOf(context.auth.identity),
      )

      return toDetail(invoice)
    },

    /**
     * Sends the invoice, or records that it reached the customer some other way.
     *
     * `7c` puts both on the screen and they are genuinely different acts. **Odeslat
     * e-mailem** is this app doing the sending, so the history is written only once the
     * mail service accepted the message — a failed send records nothing, which is what
     * keeps "Odesláno" from ever being a guess. **Označit jako odeslanou mimo aplikaci**
     * is the person telling the history what they did with an envelope, and the date is
     * theirs to give because it already happened.
     *
     * A reminder posts here too and counts against the invoice without changing its
     * state. `5d` covers the customer with no address at all: there the send is not
     * offered and only the record is.
     */
    /** `8b`: the screen that repairs a bounced address. */
    async resend(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let [settings, customer] = await Promise.all([
        repository.getSettings(),
        invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
      ])

      return context.render(
        <ResendPage
          cardEmail={customer?.email ?? null}
          editor={context.auth.identity}
          invoice={invoice}
          orgName={organisationName(settings)}
        />,
      )
    },

    /**
     * Repairs the address, optionally on the customer's card too, and sends again.
     *
     * The order matters. The address is written **before** the send, so the message goes
     * where the person asked and the history's `sent` entry names the address that was
     * actually used. A failed send then leaves the repaired address behind, which is
     * right: it was still an improvement on the one that bounced.
     */
    async resendSubmit(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let by = authorOf(context.auth.identity)
      let openedWith = String(context.formData.get('addressedTo') ?? '')
      let entered = String(context.formData.get('to') ?? '').trim()
      let editedHere = entered !== '' && entered !== openedWith

      let addressed = editedHere
        ? await repository.changeDeliveryAddress(invoice.id, entered, by)
        : invoice

      /*
       * Ticked by default, because a wrong address is almost always permanently wrong —
       * but a choice, because a one-off forward should not rewrite the record. And only
       * when something was actually edited here: pressing *Odeslat znovu* without
       * touching the field used to be able to write the same broken address onto the
       * card, which is the one outcome nobody could have wanted.
       */
      if (
        editedHere &&
        context.formData.get('saveToCustomer') === 'yes' &&
        addressed.customerId !== null
      ) {
        let customer = await repository.getCustomer(addressed.customerId)
        if (customer !== null && customer.email !== addressed.deliveryEmail) {
          await repository.updateCustomer(
            customer.id,
            { ...customer, email: addressed.deliveryEmail },
            by,
          )
        }
      }

      let [settings, customer] = await Promise.all([
        repository.getSettings(),
        addressed.customerId === null ? null : repository.getCustomer(addressed.customerId),
      ])

      let composed = renderInvoiceEmail(addressed, settings)
      let recipients = deliveryRecipients(addressed, customer, settings)

      let versionNumber = await deliverInvoice({
        composed,
        copies: recipients.copies,
        invoice: addressed,
        isReminder: false,
        mail: context.get(Mail),
        origin: context.get(AppOrigin),
        pdf: context.get(Documents),
        settings,
      })

      await repository.recordSent(
        addressed.id,
        {
          isByHand: false,
          on: today(),
          to: recipientLine(recipients),
          versionNumber,
          via: 'email',
        },
        by,
      )

      return toDetail(addressed)
    },

    async send(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let by = authorOf(context.auth.identity)
      let isReminder = context.formData.get('kind') === 'reminder'

      /*
       * The branch switcher, which performs neither act — `8b`, 22 Sep 2026. It is a
       * submit rather than a radio because each branch owns the page's heading, and `Layout`
       * draws that above anything the page could toggle in CSS. Post, flash, redirect, read
       * back: the same three steps *Vystavit dokument znovu* already takes, which keeps the
       * written message out of the URL — where `8b` wants it kept — and out of a POST answer a
       * reload would repeat.
       */
      let branch = String(context.formData.get('branch') ?? '')
      if (branch === 'record' || branch === 'send') {
        flashSendDraft(context, {
          ...sendDraftFrom(context.formData),
          invoiceId: invoice.id,
          isReminder,
        })

        return redirect(
          `${routes.invoices.compose.href({ id: invoice.id })}?kind=${isReminder ? 'reminder' : 'invoice'}&action=${branch}`,
          303,
        )
      }

      let byEmail = context.formData.get('intent') !== 'record'
      // What the customer ends up holding: the version that was attached, or — on the
      // recorded path — whatever the document currently is.
      let versionNumber = currentVersion(invoice.versions)?.versionNumber ?? null
      let recipients: Recipients = { copies: [], to: invoice.deliveryEmail }

      if (byEmail) {
        let [settings, customer] = await Promise.all([
          repository.getSettings(),
          invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
        ])

        /*
         * The addresses come from the record, the words from the form. The design has
         * the text editable per invoice before it goes, and nothing else about the
         * message is the sender's to change — retyping a recipient is how an invoice
         * ends up at the wrong company.
         */
        let addressed = isReminder
          ? renderReminderEmail(invoice, settings)
          : renderInvoiceEmail(invoice, settings)

        /*
         * `8b`: one field, every address that will receive it. The form posts the copies
         * that survived — one box per address — so what was removed is what it did not
         * post. Inverting it here keeps `keptCopies` a function that can only take away,
         * and the removal applies to this send and propagates nowhere: the card and
         * Settings are where a copy is turned off for good.
         */
        /*
         * `8b` has *Komu* editable, so an address put right here is written onto the
         * invoice before anything leaves. Without that the message would go one way and
         * the record would say another, and the next send would offer the old address.
         *
         * What decides whether it also reaches the customer's card is **an edit made in
         * this window** — not merely an address that differs from the card. `5a` lets a
         * one-off address be typed onto a single invoice on purpose, and it arrives here
         * as the field's starting value; treating "differs from the card" as the
         * condition would offer to write that deliberate exception back onto the card,
         * ticked in advance, without anybody touching the field. The value the form
         * opened with travels along so the two cases stay apart.
         */
        let openedWith = String(context.formData.get('addressedTo') ?? '')
        let addressee = String(context.formData.get('to') ?? '').trim()
        let editedHere = addressee !== '' && addressee !== openedWith

        if (editedHere && addressee !== invoice.deliveryEmail) {
          invoice = await repository.changeDeliveryAddress(invoice.id, addressee, by)
        }

        if (
          editedHere &&
          context.formData.get('saveToCustomer') === 'yes' &&
          customer !== null &&
          customer.email !== addressee
        ) {
          await repository.updateCustomer(customer.id, { ...customer, email: addressee }, by)
        }

        let offered = deliveryRecipients(invoice, customer, settings)
        let kept = new Set(context.formData.getAll('copy').map((value) => String(value)))
        recipients = {
          copies: keptCopies(
            offered.copies,
            offered.copies.map((copy) => copy.address).filter((address) => !kept.has(address)),
          ),
          to: offered.to,
        }

        let composed = {
          body: String(context.formData.get('body') ?? addressed.body),
          subject: String(context.formData.get('subject') ?? addressed.subject),
          // Not editable on the form, so it comes off the composer rather than the post.
          title: addressed.title,
          to: recipients.to,
        }

        try {
          versionNumber = await deliverInvoice({
            composed,
            copies: recipients.copies,
            invoice,
            isReminder,
            mail: context.get(Mail),
            origin: context.get(AppOrigin),
            pdf: context.get(Documents),
            settings,
          })
        } catch (error) {
          if (!isRepositoryError(error)) throw error

          /*
           * `9g`: a send that failed blocks, so it belongs on this screen as a banner
           * rather than a toast — and the screen comes back carrying what was typed. The
           * generic page in `catchProblems` would be readable but would throw away a
           * written e-mail, which is the one thing here nobody wants to do twice.
           */
          return context.render(
            <SendPage
              branch={byEmail ? 'send' : 'record'}
              cardEmail={customer?.email ?? null}
              copies={recipients.copies}
              editor={context.auth.identity}
              invoice={invoice}
              isReminder={isReminder}
              message={composed}
              orgName={organisationName(settings)}
              problem={error.message}
              repair={error.repair}
              today={today()}
            />,
            { status: 422 },
          )
        }
      }

      /*
       * `5d`'s *Předáno*, pressed on the *Vytištěno* band. A press whose answer was lost and that
       * comes again finds the paper already handed over and is answered with the doklad as it
       * stands — a second send line, or a second payment, would record one handover twice.
       */
      let isHandover = context.formData.get('handover') === 'yes'
      if (isHandover && !awaitsHandover(invoice)) return toDetail(invoice)

      // Sending is instantaneous and the app watched it happen, so it stamps the moment
      // rather than asking. The other path is about something that already happened
      // elsewhere, possibly days ago, and there the date is the person's to give.
      let via = byEmail
        ? 'email'
        : (parseSendChannel(String(context.formData.get('via') ?? '')) ?? 'post')
      let submitted = String(context.formData.get('sentOn') ?? '')
      /* The band has no date to give: *Předáno* is said at the moment it happens, so the day is the
         server's rather than whatever day the page was drawn on. */
      let sentOn =
        byEmail || isHandover ? today() : submitted === '' ? today() : parseIsoDate(submitted)
      if (sentOn === null) {
        throw repositoryError('Vyplňte datum odeslání ve tvaru dd.mm.rrrr.')
      }

      /*
       * The address is the app's answer to "where did it go", so a record made by hand carries
       * none — on any channel. `8b`: *„Aplikace zprávu neposlala a neví, z čeho ani kam odešla…
       * co se neví, se neříká."* Left in, an *E-mailem odjinud* record would read exactly like a
       * send the app performed.
       */
      let to = byEmail ? recipientLine(recipients) : ''

      /*
       * *Předáno osobně* on the band is not a record made afterwards, whatever route it posts:
       * `5d` says it at the moment it happens and the day is the server's, so the app did watch
       * it. Only `8b`'s record branch is somebody telling the history about a past act, and only
       * that one earns *zaznamenáno ručně* (`8b`, opraveno 22. 9. 2026).
       */
      let isByHand = !byEmail && !isHandover

      if (isReminder) {
        // `8c`: the reminder branch has asked for the channel and the day since it was drawn, and
        // until now threw both away. The counter moves either way — a reminder that went out in
        // an envelope is one that happened.
        await repository.recordReminder(invoice.id, { isByHand, on: sentOn, to, via }, by)
        return toDetail(invoice)
      }

      await repository.recordSent(
        invoice.id,
        // `8b`: the history names the copies too — months later it is the only record of
        // who was in a position to act on the invoice.
        { isByHand, on: sentOn, to, versionNumber, via },
        by,
      )

      /* *Předáno a zaplaceno* (`5d`, *Při předání zaplaceno*): where the money changes hands at
         the handover — cash or card — the band records both at once, the whole outstanding
         amount on the handover day by the method the invoice names. */
      if (isHandover && context.formData.get('paid') === 'yes' && offersPaidHandover(invoice)) {
        await repository.recordPayment(
          invoice.id,
          { actKey: null, amount: amountOutstanding(invoice), method: invoice.payment, on: sentOn },
          by,
        )
      }

      return toDetail(invoice)
    },

    async update(context) {
      let repository = context.get(Repository)
      let invoice = await repository.getInvoice(context.params.id)
      if (invoice === null) return notFound()

      let [settings, customers] = await Promise.all([
        repository.getSettings(),
        repository.listCustomers(),
      ])

      let values = readInvoiceForm(context.formData)
      let intent = String(context.formData.get('intent') ?? '')

      let redraw = await applyNonSavingIntent(intent, values, customers, context.get(Registry))

      if (redraw !== null) {
        return context.render(
          <InvoiceFormPage
            customers={customers}
            orderNumbers={await orderNumbersFor(repository, values.customerId)}
            editor={context.auth.identity}
            errors={redraw.errors ?? noErrors()}
            missing={[]}
            blockers={[]}
            phase="opened"
            invoice={invoice}
            orgName={organisationName(settings)}
            registry={redraw.registry}
            units={settings.units}
            values={redraw.values}
          />,
        )
      }

      // An invoice the customer already holds is not edited — see `editMode`. The
      // repository refuses it too; this is the readable half of the same rule.
      if (editMode(invoice) === 'locked') {
        throw repositoryError(
          `Faktura č. ${invoice.number ?? ''} už odešla odběrateli. Opravit ji lze jen stornem a novou fakturou.`,
        )
      }

      let errors = checkInvoiceForm(values, settings)
      let draft = buildInvoiceDraft(values, settings)

      /*
       * The koncept writing itself, and **only** a koncept: on anything already issued a save
       * files a new document version and writes `edited` into the history, so a write per field
       * left would be a version per field. That screen is caught by `5f`'s dialog instead, and
       * the status is checked here rather than trusted from the browser.
       */
      if (intent === AUTOSAVE_INTENT) {
        if (invoice.status !== 'draft') return new Response(null, { status: 409 })
        if (draft === null) return new Response(null, { status: 400 })

        await repository.updateInvoice(invoice.id, draft, authorOf(context.auth.identity))
        return saved(invoice.id)
      }

      /*
       * The same two rules as `create` — `9c` for the draft, `6d` for the preview — and one
       * more that only an edit can meet: what `9c` permits, it permits a **koncept**. An
       * invoice already issued is not one, and `5b` re-files its PDF on every save, so an
       * edit that got through half-written would put the holes in the customer's hands.
       */
      /* The same act as on the doklad, refused on the same list — `blockingIssue` reaches it
         through `toFormValues`, and here the values are already in hand. */
      let landing = issueIntent(intent, context.formData)
      let picked = customers.find((customer) => customer.id === values.customerId) ?? null
      let refusals = landing === null ? [] : blockingIssueValues(values, picked, settings)

      if (
        draft === null ||
        refusals.length > 0 ||
        (hasErrors(errors) && (intent === SAVE_AND_PREVIEW || invoice.status !== 'draft'))
      ) {
        return context.render(
          <InvoiceFormPage
            blockers={refusals.length > 0 ? refusals : listSaveBlockerProblems(values, settings)}
            customers={customers}
            orderNumbers={await orderNumbersFor(repository, values.customerId)}
            editor={context.auth.identity}
            errors={errors}
            missing={[]}
            phase={refusals.length > 0 ? 'refused-issue' : 'refused-save'}
            invoice={invoice}
            orgName={organisationName(settings)}
            units={settings.units}
            values={values}
          />,
          { status: 400 },
        )
      }

      let by = authorOf(context.auth.identity)
      let updated = await repository.updateInvoice(invoice.id, draft, by)

      /* The saved koncept's own `Vystavit a …`, which is the same button the unsaved form
         carries — one act with one home per surface, whatever state the koncept is in. */
      if (landing !== null) {
        return await performIssue({
          customer: picked,
          identity: context.auth.identity,
          invoice: updated,
          landing,
          pdf: context.get(Documents),
          remembers: remembersDelivery(context.formData),
          repository,
          signatures: context.get(Signatures),
        })
      }

      /*
       * A save that changed what the document prints files a new version, and one that did
       * not files none — which is exactly what the band above the form promises, condition and
       * all: *„Pokud se změnily údaje na dokladu, uložením vznikne jeho nová verze."* (`5b`,
       * `5c`). A document whose figures no longer match the invoice is the
       * one thing a re-render prevents, and `5c` needs the older version to stay filed beside
       * the new one — which it does, because nothing here overwrites.
       *
       * Only for something already issued. A draft has no number to name a file after,
       * which is why `applyDocumentVersion` refuses one outright.
       *
       * A converter that is down leaves the edit saved and the document stale, and says
       * so. That is worse than it sounds only if nobody reads the error: the customer
       * still holds the old version, which is exactly what "K opravě" means, and the way
       * out is to save again — the filed snapshot still differs, so that save files it.
       */
      let filedVersion = currentVersion(updated.versions)
      if (
        updated.status !== 'draft' &&
        (filedVersion === null || hasEditSinceFiled(updated, filedVersion.snapshot))
      ) {
        let filed = await fileInvoiceDocument({
          by,
          invoice: updated,
          pdf: context.get(Documents),
          renderHtml: (printed) => renderInvoiceDocumentHtml(printed, context.get(Signatures)),
        })
        updated = await repository.recordDocumentVersion(updated.id, filed, by)
      }

      /* `5f`'s dialog saves without wanting a page, and needs an answer that a redirect to the
         sign-in cannot be taken for. */
      if (context.request.headers.get('Accept')?.includes('application/json') === true) {
        return new Response(null, { status: 204 })
      }

      /*
       * The preview comes after the re-file, not instead of it: `6d` puts `Stáhnout PDF`
       * on the bar of a just-corrected invoice precisely because the sheet on screen and
       * the filed document are then the same thing.
       */
      return intent === SAVE_AND_PREVIEW ? toPreview(updated) : toDetail(updated)
    },
  },
})
