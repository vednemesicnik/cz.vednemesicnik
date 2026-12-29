import { formatDate } from './dates.ts'
import { currentVersion } from './document-version.ts'
import type { Invoice, Settings } from './invoice.ts'
import {
  correctionDirection,
  isPaidInPerson,
  paymentOnDocumentLabel,
  variableSymbol,
} from './invoice.ts'
import { formatAmountWithCurrency, formatSigned } from './public/money.ts'

/**
 * The message an invoice or a reminder goes out with.
 *
 * ## What this does and does not do
 *
 * It composes. It does not send — `invoice-delivery.ts` does, and it is handed what
 * comes out of here. The split is worth keeping: composing is a pure function over an
 * invoice and a template, testable without a mail service anywhere near it.
 *
 * The text comes from a template in Nastavení and stays editable per invoice before it
 * goes. The recipient does not: that comes off the customer record, because retyping an
 * address is how an invoice reaches the wrong company.
 *
 * The QR code is deliberately not in the body. The design's reason is worth keeping
 * written down: mail clients block images, so a payment QR in an e-mail is a broken
 * rectangle for most recipients. It belongs on the document, which travels as PDF.
 */

/** One row of the payment block: the label the message prints and the value beside it. */
export type PaymentLine = {
  label: string
  /**
   * Whether the value is a figure somebody reads down a column.
   *
   * The message ignores it — its rows are a table with one rule for every cell — but the
   * card marks its numbers with `.num` and must not mark `Hotově`, which is a word. Same
   * rule as the sheet's splatnost cell: the mark belongs to the value, not the column
   * (Tokeny 04). It rides on the line because whether a value is a number is the line's
   * property, not the surface's opinion of it.
   */
  numeric: boolean
  value: string
}

/**
 * The payment block of the message, in the order somebody retypes it into their banking app.
 *
 * Read by two surfaces, which is the whole point of it living here. The message prints these
 * rows (`8a`), and the send screen's *Co odchází* card lists them back — and `8b` decided the
 * card is **a listing of the message**, not of the invoice: *"Nadpis je slib, tak ať platí."*
 * A card built from its own reading of the invoice is how it came to promise a splatnost row
 * the message would not carry. One function means the two cannot disagree about that again.
 *
 * {@link isPaidInPerson} rather than `dueDateOnDocument`: money that changes hands at
 * the counter leaves the amount and the method, because in a message every line is an
 * invitation and an account number under an amount paid on the spot reads as "send it". The
 * sheet keeps all three — its panel is a grid somebody reads by habit, not a list of
 * instructions — so the two surfaces answer different questions and read different predicates
 * (`7c`, *"Který predikát čte která plocha"*).
 */
export function paymentLines(invoice: Invoice): PaymentLine[] {
  /*
   * A corrective document that lowers the invoice carries the figure and no coordinates. `7j`: *„Doklad nemá splatnost,
   * variabilní symbol ani QR kód — platební souřadnice na něm nejsou, protože se nic neplatí."*
   * The sheet has held that from the start; the message reaches it here, which is what `8b`
   * left to the act of sending one — *„Sjednotit ty dva predikáty je vlastní rozhodnutí a přijde
   * s odesíláním opravných dokladů"*.
   *
   * Ahead of {@link isPaidInPerson}, because that predicate answers false for a corrective
   * document — which is right for the sheet, and would put an account number under an amount
   * nobody owes if the branch below were reached.
   */
  if (correctionDirection(invoice) === 'decrease') {
    /* The label is the invoice's own — `8a`: *„Částka je týž řádek jako u faktury — směr peněz
       nese znaménko, ne druhý název."* The minus is drawn, and it is the whole of what says
       which way the money goes. */
    return [
      {
        label: 'Částka',
        numeric: true,
        value: formatSigned(invoice.total, formatAmountWithCurrency),
      },
    ]
  }

  if (isPaidInPerson(invoice)) {
    return [
      { label: 'Částka', numeric: true, value: formatAmountWithCurrency(invoice.total) },
      {
        label: 'Způsob úhrady',
        numeric: false,
        value: paymentOnDocumentLabel(invoice.payment),
      },
    ]
  }

  let lines: PaymentLine[] = [
    { label: 'Částka', numeric: true, value: formatAmountWithCurrency(invoice.total) },
    { label: 'Číslo účtu', numeric: true, value: invoice.issuer.supplier.accountNumber },
  ]

  let symbol = variableSymbol(invoice)
  if (symbol !== null) {
    lines.push({ label: 'Variabilní symbol', numeric: true, value: symbol })
  }

  lines.push({ label: 'Splatnost', numeric: true, value: formatDate(invoice.dueDate) })

  return lines.filter((line) => line.value !== '')
}

/** Placeholders a template may use. Anything unrecognised is left alone. */
const PLACEHOLDERS = ['castka', 'cislo', 'dodavatel', 'odberatel', 'predmet', 'splatnost'] as const

export type Placeholder = (typeof PLACEHOLDERS)[number]

export const PLACEHOLDER_LIST: readonly Placeholder[] = PLACEHOLDERS

export type InvoiceMessage = {
  body: string
  subject: string
  /**
   * The heading inside the message, which is not the subject.
   *
   * `8a` heads the body *"Faktura 20260009"* while the subject carries the supplier's
   * name after it — the mailbox needs to say who is writing, the open message does not.
   * `8c` diverges further still: *"Faktura 20260009 zůstává neuhrazená"*. So all three
   * strings are composed here rather than derived from one another.
   */
  title: string
  /**
   * The one address the document is addressed to.
   *
   * Copies are deliberately not here. `8b` makes "who gets this" a single list built
   * from the customer's card and from Settings, which is `invoice-recipients.ts` — a
   * template has no business deciding it.
   */
  to: string
}

/**
 * The subject of the first line item, used for `{predmet}`.
 *
 * One line is the common case and reads well ("faktura 20260009 za Přednášku…").
 * More than one has no short honest summary, so it falls back to the count.
 */
function subjectOf(invoice: Invoice): string {
  let [first, ...rest] = invoice.items
  if (first === undefined) return 'poskytnuté služby'
  if (rest.length === 0) return first.description

  return `${first.description} a další ${rest.length}`
}

function valuesFor(invoice: Invoice, settings: Settings): Record<Placeholder, string> {
  return {
    castka: formatAmountWithCurrency(invoice.total),
    cislo: invoice.number ?? '',
    dodavatel: settings.supplier.name,
    odberatel: invoice.customer.name,
    predmet: subjectOf(invoice),
    splatnost: formatDate(invoice.dueDate),
  }
}

/**
 * Substitutes `{placeholder}` throughout the template.
 *
 * Unknown names are left as they were typed rather than blanked. A settings field
 * with a typo in it should show the typo, not silently swallow a sentence — the
 * person can then see what went wrong and fix it.
 */
export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match)
}

function recipient(invoice: Invoice): string {
  return invoice.deliveryEmail.trim()
}

/**
 * Whether the customer is already holding an older document than the one going out.
 *
 * Read off the history rather than off the version count: a second version that was
 * rendered but never sent replaces nothing, because nobody outside this app has seen the
 * first. What matters is that a *send* went out under a lower version than the current
 * one — that is precisely when the recipient has two documents and needs telling which
 * one counts.
 */
function supersededSend(invoice: Invoice): boolean {
  let current = currentVersion(invoice.versions)?.versionNumber
  if (current === undefined) return false

  return invoice.history.some(
    (event) =>
      event.kind === 'sent' && event.versionNumber !== null && event.versionNumber < current,
  )
}

/**
 * `5c`: *"v e-mailu verze 2 je řečeno, že nahrazuje dřívější"*.
 *
 * Deliberately without the version number. "Verze 2" is this app's word for it; the
 * customer has one invoice in their inbox and one in their hand, and what they need is
 * which to pay from — a number that means nothing to them would only invite the
 * question.
 */
const REPLACES_EARLIER =
  'Tato faktura nahrazuje tu, kterou jsme vám poslali dříve — řiďte se prosím touto.'

/**
 * The message a corrective document goes out with, composed here rather than filled from the
 * template in Nastavení.
 *
 * `8a`, 12 Sep 2026: *„šablona je uživatelův text o jeho vztahu s odběratelem, tělo opravného
 * dokladu je výrok aplikace o dokladu."* The default template reads *„posíláme fakturu {cislo}
 * … níže údaje k platbě"*, which on a minus document is false twice over — and a text the
 * association may rewrite is one that can turn this message back into a demand for payment,
 * which is the one thing the whole path exists to rule out. `7i` promised the template by
 * pointing at the screen; the screen is shared, the words are not.
 *
 * The heading carries two no-break spaces, and they are the only thing guaranteed about how it
 * wraps: the identification may break anywhere, *není k úhradě* may not.
 */
function renderCorrectionEmail(invoice: Invoice, settings: Settings): InvoiceMessage {
  let number = invoice.number ?? ''
  let corrected = invoice.corrects?.number ?? ''

  return {
    body: `Dobrý den,\n\nposíláme opravný doklad k faktuře ${corrected}. V příloze je PDF.`,
    subject: `Opravný doklad ${number} — ${settings.supplier.name}`,
    title: `Opravný doklad ${number} není\u00a0k\u00a0úhradě`,
    to: recipient(invoice),
  }
}

/**
 * The message a corrective document that raises the invoice goes out with (`8a`, 13 Sep 2026).
 *
 * Composed here for the reason the decrease's is: the template in Nastavení is about an invoice.
 * The subject identifies the document as in both directions; the heading says what is asked —
 * *k úhradě* and how much, to the heller like every amount the app prints. The no-break space holds
 * *k úhradě* together, and the figure may wrap, because it stands in the panel below as well.
 */
function renderIncreaseEmail(invoice: Invoice, settings: Settings): InvoiceMessage {
  let number = invoice.number ?? ''
  let corrected = invoice.corrects?.number ?? ''

  return {
    body: `Dobrý den,\n\nposíláme opravný doklad k faktuře ${corrected}, kterým se částka zvyšuje. V příloze je PDF.`,
    subject: `Opravný doklad ${number} — ${settings.supplier.name}`,
    title: `Opravný doklad ${number} k\u00a0úhradě ${formatAmountWithCurrency(invoice.total)}`,
    to: recipient(invoice),
  }
}

export function renderInvoiceEmail(invoice: Invoice, settings: Settings): InvoiceMessage {
  let direction = correctionDirection(invoice)
  if (direction === 'decrease') return renderCorrectionEmail(invoice, settings)
  if (direction === 'increase') return renderIncreaseEmail(invoice, settings)

  let values = valuesFor(invoice, settings)
  let body = fillTemplate(settings.invoice.emailTemplate, values)
  let replaces = supersededSend(invoice)

  return {
    // Above the template, not below it: the one sentence that changes what the reader
    // should do with the attachment has to be read before the attachment is opened.
    body: replaces ? `${REPLACES_EARLIER}\n\n${body}` : body,
    // `5c` has the corrected document's subject carry "opravená faktura", so the two
    // messages are told apart in a mailbox without opening either.
    subject: replaces
      ? `Opravená faktura ${values.cislo} — ${settings.supplier.name}`
      : `Faktura ${values.cislo} — ${settings.supplier.name}`,
    title: replaces ? `Opravená faktura ${values.cislo}` : `Faktura ${values.cislo}`,
    to: recipient(invoice),
  }
}

export function renderReminderEmail(invoice: Invoice, settings: Settings): InvoiceMessage {
  /*
   * `8c`, second message (13 Sep 2026): a reminder of an increase is composed here, for the reason
   * its first message is — the template in Nastavení is about an invoice, and no one wording could
   * be true of both. The document's number has to stand in the subject and the heading: the panel
   * names only the invoice's, as the symbol to pay under, and a customer who paid that invoice
   * would rightly take a message naming nothing else for a mistake.
   */
  if (correctionDirection(invoice) === 'increase') {
    let number = invoice.number ?? ''
    let corrected = invoice.corrects?.number ?? ''

    return {
      body: `Dobrý den,\n\nopravný doklad ${number} k faktuře ${corrected} jsme zatím nedostali zaplacený. Možná zapadl — pro jistotu posíláme údaje znovu.`,
      subject: `Připomínka — opravný doklad ${number} po splatnosti`,
      title: `Opravný doklad ${number} zůstává neuhrazený`,
      to: recipient(invoice),
    }
  }

  let values = valuesFor(invoice, settings)

  return {
    body: fillTemplate(settings.invoice.reminderTemplate, values),
    subject: `Připomenutí — faktura ${values.cislo} po splatnosti`,
    // `8c` heads the reminder with the fact rather than the document's name.
    title: `Faktura ${values.cislo} zůstává neuhrazená`,
    to: recipient(invoice),
  }
}
