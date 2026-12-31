import * as schema from 'remix/data-schema'
import * as formSchema from 'remix/data-schema/form-data'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Customer } from './customer.ts'
import { missingBillingDetails, toBillingParty, toInvoiceDelivery } from './customer.ts'
import { parseIsoDate } from './dates.ts'
import type {
  BillingParty,
  Invoice,
  InvoiceDraft,
  InvoiceItem,
  Settings,
  Supplier,
} from './invoice.ts'
import { readInvoiceDelivery, readInvoicePayment } from './invoice.ts'
import type { ItemErrorField } from './public/invoice-items.ts'
import { ITEM_COLUMNS, ITEM_ERROR_FIELDS, ITEM_ERRORS } from './public/invoice-items.ts'
import {
  lineTotal,
  parseAmount,
  parseDecimal,
  readRounding,
  readsAsNumber,
} from './public/money.ts'
import { isEmailLike } from './public/email-address.ts'
import type { RegisteredParty } from './public/registry.ts'
import { fillFromRegistry, isWellFormedIco } from './public/registry.ts'
import { startingUnit } from './public/units.ts'

/**
 * The invoice form: reading it, validating it, and turning it into a draft.
 *
 * Two stages on purpose. `formSchema.object` is good at pulling typed values out of
 * `FormData`, but it is **flat** — no nested objects, no indexed arrays — and it
 * cannot express rules that span fields ("due date must not precede the issue
 * date"). So extraction is schema-driven and validation is a plain function,
 * which also makes the rules unit-testable without a request.
 *
 * The Czech messages are taken verbatim from the Apps Script `validate-invoice.gs`.
 * They are the app's entire error UX and users already know them.
 */

const TEXT = schema.defaulted(schema.string(), '').transform((value) => value.trim())
const TEXT_LIST = schema.defaulted(schema.array(schema.string()), [])

/**
 * Item rows are **repeated field names in document order**, not `item[0].description`.
 * Nothing in `form-data` parses index syntax, and `getAll()` preserves document
 * order, so the four parallel arrays line up by position.
 *
 * The invariant this rests on: every row must always submit all four fields. No
 * `disabled` inputs, no checkboxes, no optional selects inside a row — any of
 * those would shift one array against the others and silently mis-pair the data.
 *
 * `item.new` is the one item field outside the four: the ghost row at the foot of the
 * table (`5a`), which has a Popis and nothing else. Under `item.description` it would be a
 * description with no quantity beside it, and every row after it would be paired with the
 * wrong one.
 */
const invoiceFormSchema = formSchema.object({
  city: formSchema.field(TEXT, { name: 'customer.city' }),
  customerId: formSchema.field(TEXT),
  delivery: formSchema.field(TEXT),
  descriptions: formSchema.fields(TEXT_LIST, { name: 'item.description' }),
  dueDate: formSchema.field(TEXT),
  dueDays: formSchema.field(TEXT),
  deliveryEmail: formSchema.field(TEXT, { name: 'deliveryEmail' }),
  identificationNumber: formSchema.field(TEXT, { name: 'customer.identificationNumber' }),
  issueDate: formSchema.field(TEXT),
  name: formSchema.field(TEXT, { name: 'customer.name' }),
  newItem: formSchema.field(TEXT, { name: 'item.new' }),
  note: formSchema.field(TEXT),
  orderNumber: formSchema.field(TEXT),
  payment: formSchema.field(TEXT),
  rounding: formSchema.field(TEXT),
  quantities: formSchema.fields(TEXT_LIST, { name: 'item.quantity' }),
  street: formSchema.field(TEXT, { name: 'customer.street' }),
  taxNumber: formSchema.field(TEXT, { name: 'customer.taxNumber' }),
  unitPrices: formSchema.fields(TEXT_LIST, { name: 'item.unitPrice' }),
  units: formSchema.fields(TEXT_LIST, { name: 'item.unit' }),
  zip: formSchema.field(TEXT, { name: 'customer.zip' }),
})

/** One item row exactly as it was typed. */
export type ItemFormValues = {
  description: string
  quantity: string
  unit: string
  unitPrice: string
}

/**
 * The form exactly as it was submitted — every value still a string.
 *
 * Re-rendering after a validation failure hands these straight back to the inputs,
 * so nobody has to retype anything, including the parts that were wrong.
 */
export type InvoiceFormValues = {
  customer: BillingParty
  /**
   * Which stored customer this invoice belongs to, or `''` for a party typed
   * straight onto the form. The billing fields beside it are still what gets
   * printed — see `toBillingParty` for why the document keeps its own copy.
   */
  customerId: string
  /** `5a`'s segmented control — prefilled from the customer, changeable here. */
  delivery: string
  /** The design's "E-mail pro odeslání" — delivery, never printed. */
  deliveryEmail: string
  dueDate: string
  /** A convenience only. The invoice stores two dates and no term. */
  dueDays: string
  issueDate: string
  items: ItemFormValues[]
  note: string
  /** The customer's purchase order. Never required — see `Invoice.orderNumber`. */
  orderNumber: string
  /** `5a`'s other segmented control, and what decides whether the sheet carries a QR. */
  payment: string
  /**
   * Carried, not chosen: the customer's preference decides it and the document keeps a
   * copy. There is no control on the form, so it travels as a hidden field to survive the
   * round trip through the preview.
   */
  rounding: string
}

export type InvoiceFormErrors = {
  customer: Partial<Record<keyof BillingParty, string>>
  deliveryEmail?: string
  dueDate?: string
  issueDate?: string
  /** Problems with the invoice as a whole, shown above the form. */
  form: InvoiceFormProblem[]
  /** Parallel to `values.items`. */
  items: Partial<Record<keyof ItemFormValues, string>>[]
}

/**
 * Which field a message belongs to, for a block that has to take the reader there.
 *
 * The block above the form links every bullet to its field (`9c/1`, `9c/7`), and a sentence
 * carries no coordinates a link could use: *„Popis u položky 1: …"* names the row in Czech,
 * not by index. So the anchor travels beside the sentence and the screen decides what it is
 * called there — a domain that knew about `#row-0-description` would be a domain that knew
 * about the DOM.
 *
 * `invoice` is what no field owns — an invoice with no items, a total that is not positive —
 * and `supplier` what is filled in in `Nastavení`. `customerRecord` belongs to the stored customer rather than to
 * this form, so its bullet goes to the customer's card instead (`Odběratel - údaje 1m`); nothing here
 * produces it, because nothing here reads a customer.
 */
export type InvoiceFormAnchor =
  | { field: keyof BillingParty; kind: 'customer' }
  | { kind: 'customerRecord' }
  | { kind: 'deliveryEmail' }
  | { kind: 'dueDate' }
  | { kind: 'invoice' }
  | { kind: 'issueDate' }
  | { column: ItemErrorField; index: number; kind: 'item' }
  | { kind: 'supplier' }

export type InvoiceFormProblem = { anchor: InvoiceFormAnchor; message: string }

/** @param unit What a new row starts with, by the units Settings offer (`startingUnit`). */
export function createEmptyItem(unit: string): ItemFormValues {
  return { description: '', quantity: '1', unit, unitPrice: '' }
}

/** A clean slate — what a screen sends when nothing has been asked of the values yet. */
export function noErrors(): InvoiceFormErrors {
  return { customer: {}, form: [], items: [] }
}

/** The order the form draws the billing block in, so a summary reads down the screen. */
const CUSTOMER_FIELD_ORDER: (keyof BillingParty)[] = [
  'name',
  'identificationNumber',
  'taxNumber',
  'street',
  'zip',
  'city',
]

/**
 * Every message in `errors` as one flat list, in the order the form reads.
 *
 * The row messages are taken from `form` rather than from `items`: `checkInvoiceForm`
 * puts a named copy there — *"Množství u položky „Materiál na workshop“…"* — because the
 * bare field sentence does not say which row it belongs to, and away from the table
 * nothing else does either.
 */
export function listInvoiceFormProblems(errors: InvoiceFormErrors): InvoiceFormProblem[] {
  let problems: InvoiceFormProblem[] = []

  for (let field of CUSTOMER_FIELD_ORDER) {
    let message = errors.customer[field]
    if (message !== undefined) problems.push({ anchor: { field, kind: 'customer' }, message })
  }

  for (let [kind, message] of [
    ['deliveryEmail', errors.deliveryEmail],
    ['issueDate', errors.issueDate],
    ['dueDate', errors.dueDate],
  ] as const) {
    if (message !== undefined) problems.push({ anchor: { kind }, message })
  }

  return [...problems, ...errors.form]
}

/** The same list for a screen that has nowhere to send the reader — the doklad, a refusal. */
export function listInvoiceFormErrors(errors: InvoiceFormErrors): string[] {
  return listInvoiceFormProblems(errors).map((problem) => problem.message)
}

export function hasErrors(errors: InvoiceFormErrors): boolean {
  return (
    errors.form.length > 0 ||
    errors.issueDate !== undefined ||
    errors.dueDate !== undefined ||
    Object.keys(errors.customer).length > 0 ||
    errors.items.some((item) => Object.keys(item).length > 0)
  )
}

/** Reads the submitted form. Never throws — every value is optional at this stage. */
export function readInvoiceForm(
  source: FormData | URLSearchParams,
  units: readonly string[],
): InvoiceFormValues {
  let raw = schema.parse(invoiceFormSchema, source)

  let rowCount = Math.max(
    raw.descriptions.length,
    raw.quantities.length,
    raw.units.length,
    raw.unitPrices.length,
  )

  let items = Array.from({ length: rowCount }, (_unused, index) => ({
    description: raw.descriptions[index] ?? '',
    quantity: raw.quantities[index] ?? '',
    unit: raw.units[index] ?? '',
    unitPrice: raw.unitPrices[index] ?? '',
  }))

  /*
   * Text in the ghost row arrives only when nothing turned it into a row first — typed before
   * the island hydrated, or with scripting off. It becomes the row it would have become on
   * the screen, so the words survive whichever submit came next.
   */
  if (raw.newItem !== '')
    items.push({ ...createEmptyItem(startingUnit(units)), description: raw.newItem })

  return {
    customer: {
      city: raw.city,
      identificationNumber: raw.identificationNumber,
      name: raw.name,
      street: raw.street,
      taxNumber: raw.taxNumber,
      zip: raw.zip,
    },
    customerId: raw.customerId,
    delivery: raw.delivery,
    deliveryEmail: raw.deliveryEmail,
    dueDate: raw.dueDate,
    dueDays: raw.dueDays,
    issueDate: raw.issueDate,
    items,
    note: raw.note,
    orderNumber: raw.orderNumber,
    payment: raw.payment,
    rounding: raw.rounding,
  }
}

/**
 * Writes the form back out, exactly as `readInvoiceForm` expects to read it.
 *
 * This exists so the preview page can carry the submitted values through as hidden
 * inputs without a second, hand-maintained list of field names. The two functions
 * are inverses and there is a round-trip test holding them to it.
 *
 * Item fields are appended row by row, so `getAll()` hands the four parallel arrays
 * back paired the way they went in — the same document-order invariant the schema
 * above rests on.
 */
export function toFormData(values: InvoiceFormValues): FormData {
  let formData = new FormData()

  formData.set('customer.name', values.customer.name)
  formData.set('customer.identificationNumber', values.customer.identificationNumber)
  formData.set('customer.taxNumber', values.customer.taxNumber)
  formData.set('customer.street', values.customer.street)
  formData.set('customer.zip', values.customer.zip)
  formData.set('customer.city', values.customer.city)
  formData.set('deliveryEmail', values.deliveryEmail)
  formData.set('customerId', values.customerId)
  formData.set('delivery', values.delivery)
  formData.set('payment', values.payment)

  formData.set('issueDate', values.issueDate)
  formData.set('dueDate', values.dueDate)
  formData.set('dueDays', values.dueDays)
  formData.set('note', values.note)
  formData.set('orderNumber', values.orderNumber)
  formData.set('rounding', values.rounding)

  for (let item of values.items) {
    formData.append('item.description', item.description)
    formData.append('item.quantity', item.quantity)
    formData.append('item.unit', item.unit)
    formData.append('item.unitPrice', item.unitPrice)
  }

  return formData
}

/**
 * How a sentence names its row where the row is not visible: by its description, or by its
 * position when there is none — without it the empty description has no way to say which row.
 */
function rowLabel(row: ItemFormValues, index: number): string {
  return row.description === '' ? `${index + 1}` : `„${row.description}“`
}

/** A row nobody filled in at all. Trailing blanks are dropped, not reported. */
function isBlank(item: ItemFormValues): boolean {
  return (
    item.description === '' &&
    item.unitPrice === '' &&
    (item.quantity === '' || item.quantity === '1') &&
    (item.unit === '' || item.unit === 'ks')
  )
}

const CZECH_LIST = new Intl.ListFormat('cs', { type: 'conjunction' })

/** A field of _Údaje spolku_ in the three cases the sentences below need it in. */
type MissingDetail = { accusative: string; genitive: string; nominative: string }

/** The supplier's fields an invoice cannot go out without, besides the name and the IBAN. */
function missingSupplierDetails(supplier: Supplier): MissingDetail[] {
  let details: [value: string, name: MissingDetail][] = [
    [supplier.ico, { accusative: 'IČO', genitive: 'IČO', nominative: 'IČO' }],
    [
      supplier.street,
      { accusative: 'ulici a číslo', genitive: 'ulice a čísla', nominative: 'ulice a číslo' },
    ],
    [supplier.city, { accusative: 'obec', genitive: 'obce', nominative: 'obec' }],
    [supplier.zip, { accusative: 'PSČ', genitive: 'PSČ', nominative: 'PSČ' }],
  ]
  return details.filter(([value]) => value.trim() === '').map(([, name]) => name)
}

/** Whoever reads why an invoice cannot be issued: only an administrator may open Settings. */
export type InvoiceFormReader = { isAdministrator: boolean }

/** What a member asks for instead of being sent to Settings, which they may not open. */
function requestToAdministrator(what: string): string {
  return tied`Požádejte správce Fakturace o doplnění ${what}.`
}

/** The same problems as `supplierProblems` names to an administrator, for a member. */
function supplierRequests(supplier: Supplier): string[] {
  let requests: string[] = []

  if (supplier.iban === '') requests.push(requestToAdministrator('IBANu'))
  if (supplier.name === '') requests.push(requestToAdministrator('názvu spolku'))
  let missing = missingSupplierDetails(supplier)
  let [only] = missing
  if (missing.length === 1 && only !== undefined) {
    requests.push(requestToAdministrator(only.genitive))
  } else if (missing.length > 1) {
    let names = CZECH_LIST.format(missing.map(({ nominative }) => nominative))
    requests.push(requestToAdministrator(`těchto údajů: ${names}`))
  }

  return requests
}

/**
 * What in Nastavení stands between any invoice and being issued.
 *
 * Each sentence names the Settings section it is fixed in, since nothing here is on the invoice
 * form. The IBAN is refused rather than issued without a QR: an invoice nobody can pay from
 * their phone is a support request waiting to happen. Who issued it and where they can be found
 * are required on an invoice, not decoration.
 */
function supplierProblems(supplier: Supplier): string[] {
  let problems: string[] = []

  if (supplier.iban === '') problems.push('V Nastavení v sekci Vystavování faktur vyplňte IBAN.')
  if (supplier.name === '') {
    problems.push('V Nastavení v sekci Údaje spolku vyplňte název spolku.')
  }
  let missing = missingSupplierDetails(supplier)
  if (missing.length > 0) {
    problems.push(
      `V Nastavení v sekci Údaje spolku vyplňte ${CZECH_LIST.format(missing.map(({ accusative }) => accusative))}.`,
    )
  }

  return problems
}

/**
 * The sentence a malformed IČO earns, or nothing.
 *
 * Its own function because two acts refuse on it: saving, among every other rule, and the
 * register lookup, which refuses on this one alone before anything leaves for ARES. The lookup
 * is the one that requires it — an invoice may go to somebody with no IČO, but the register can
 * only be asked about one.
 */
export function checkIco(raw: string, options: { isRequired?: boolean } = {}): string | undefined {
  if (raw === '' && options.isRequired !== true) return undefined

  return isWellFormedIco(raw) ? undefined : 'IČO musí mít osm číslic.'
}

/**
 * Whether Nastavení holds everything an invoice needs from the supplier — the same test
 * `checkInvoiceForm` refuses to issue on, for a screen that offers to go and fill it in.
 */
export function isSupplierReadyToInvoice(settings: Settings): boolean {
  return supplierProblems(settings.supplier).length === 0
}

/**
 * Every rule the form has, as messages beside the fields that caused them.
 *
 * Deciding only — `buildInvoiceDraft` below does the building, and they are two
 * functions because a draft is allowed to be wrong. `9c`: *"Koncept se uloží i s chybami
 * — vystavení je zamčené, dokud nejsou opravené."* So the save asks whether the values
 * can be **stored** and this asks whether the invoice can be **issued**; one function
 * answering both could only ever refuse both at once.
 *
 * Both halves read the same values with the same parsers, so a rule stated here and a
 * figure built there cannot disagree about what was typed.
 */
export function checkInvoiceForm(
  values: InvoiceFormValues,
  settings: Settings,
  { isAdministrator }: InvoiceFormReader = { isAdministrator: true },
): InvoiceFormErrors {
  let errors = noErrors()
  let tell = isAdministrator ? supplierProblems : supplierRequests

  for (let message of tell(settings.supplier)) {
    errors.form.push({ anchor: { kind: 'supplier' }, message })
  }

  if (values.customer.name === '') {
    errors.customer.name = 'Vyplňte název odběratele.'
  }
  /* The document prints its own copy, which the customer's whole record says nothing about. A party
     with no record may be billed by name alone. */
  let missing = values.customerId === '' ? [] : missingBillingDetails(values.customer)
  if (values.customer.name !== '' && missing.length > 0) {
    errors.form.push({
      anchor: {
        field: ADDRESS_FIELDS.find((field) => values.customer[field] === '') ?? 'street',
        kind: 'customer',
      },
      message: incompleteCustomerText(values.customer.name, missing),
    })
  }
  if (values.deliveryEmail !== '' && !isEmailLike(values.deliveryEmail)) {
    errors.deliveryEmail = `"${values.deliveryEmail}" nevypadá jako e‑mailová adresa.`
  }
  let icoError = checkIco(values.customer.identificationNumber)
  if (icoError !== undefined) errors.customer.identificationNumber = icoError

  let issueDate = parseIsoDate(values.issueDate)
  if (issueDate === null) {
    errors.issueDate = 'Vyplňte datum vystavení ve tvaru dd.mm.rrrr.'
  }

  let dueDate: Temporal.PlainDate | null = null
  if (values.dueDate === '') {
    // Blank means "use the default term", the same as the Apps Script version.
    if (issueDate !== null) dueDate = issueDate.add({ days: settings.invoice.dueDays })
  } else {
    dueDate = parseIsoDate(values.dueDate)
    if (dueDate === null) {
      errors.dueDate = 'Vyplňte datum splatnosti ve tvaru dd.mm.rrrr.'
    }
  }

  if (
    issueDate !== null &&
    dueDate !== null &&
    Temporal.PlainDate.compare(dueDate, issueDate) < 0
  ) {
    errors.dueDate = 'Datum splatnosti nemůže předcházet datu vystavení.'
  }

  let soundRows = 0
  let total = 0

  for (let [index, row] of values.items.entries()) {
    errors.items[index] = {}
    if (isBlank(row)) continue

    let rowErrors = errors.items[index]
    let quantity = parseDecimal(row.quantity)
    let unitPrice = parseAmount(row.unitPrice)

    if (row.description === '') {
      rowErrors.description = ITEM_ERRORS.emptyDescription
    }
    /*
     * Unreadable before non-positive: `parseDecimal('dva')` is 0, so without this the
     * message would be "musí být kladné" for text that is not a number at all. The field
     * has been saying so quietly since it was typed — this is the same error at the
     * volume the design gives it on submit, where it also stops the invoice.
     */
    if (!readsAsNumber(row.quantity)) {
      rowErrors.quantity = ITEM_ERRORS.unreadableQuantity
    } else if (!(quantity > 0)) {
      rowErrors.quantity = ITEM_ERRORS.nonPositiveQuantity
    }
    if (!readsAsNumber(row.unitPrice)) {
      rowErrors.unitPrice = ITEM_ERRORS.unreadablePrice
    } else if (unitPrice < 0) {
      rowErrors.unitPrice = ITEM_ERRORS.negativePrice
    }

    /*
     * Into the summary as well. **The prefix names the coordinates the place does not show**:
     * under the row only the column, because the row is right above it; here both, because the
     * summary is read with the table out of sight. One sentence, two prefixes — design, 19 Aug
     * 2026, which is also why no message opens with its own column.
     */
    for (let field of ITEM_ERROR_FIELDS) {
      let message = rowErrors[field]
      if (message === undefined) continue

      errors.form.push({
        anchor: { column: field, index, kind: 'item' },
        message: `${ITEM_COLUMNS[field]} u položky ${rowLabel(row, index)}: ${message}`,
      })
    }

    if (Object.keys(rowErrors).length > 0) continue

    soundRows += 1
    total += lineTotal(quantity, unitPrice)
  }

  let filledRows = values.items.filter((row) => !isBlank(row)).length
  if (filledRows === 0) {
    errors.form.push({
      anchor: { kind: 'invoice' },
      message: 'Faktura musí mít alespoň jednu položku.',
    })
  }

  // Only once every filled row reads: a total of zero because one line is unreadable is
  // the row's error twice, and the second telling names no row to go and fix.
  if (filledRows > 0 && soundRows === filledRows && !(total > 0)) {
    errors.form.push({
      anchor: { kind: 'invoice' },
      message: 'Celková částka faktury musí být kladná.',
    })
  }

  return errors
}

/** The address in the order the form draws it. */
const ADDRESS_FIELDS = ['street', 'zip', 'city'] as const

/** Why an invoice cannot be issued to this customer, on the document and in their record alike. */
export function incompleteCustomerText(name: string, missing: readonly string[]): string {
  return `Odběratel ${name} nemá kompletní údaje — chybí ${missing.join(', ')}.`
}

/**
 * What stops the draft being written at all, in the order the form reads.
 *
 * The summary above the form counts these and nothing else: `9c` lets a koncept be saved with
 * errors in it, so listing the ones that did not stop the save would make the heading lie about
 * the act — *"jinak číslo lže o aktu"* (`Chybový stav pole`, 19. 8. 2026).
 *
 * The conditions are `buildInvoiceDraft`'s, stated a second time because the two answer
 * different questions — one builds, one explains. `invoice-form.test.ts` holds them to agreeing
 * rather than a comment asking the next reader to.
 */
export function listSaveBlockerProblems(
  values: InvoiceFormValues,
  settings: Settings,
): InvoiceFormProblem[] {
  let errors = checkInvoiceForm(values, settings)
  let blocking: InvoiceFormProblem[] = []

  if (parseIsoDate(values.issueDate) === null && errors.issueDate !== undefined) {
    blocking.push({ anchor: { kind: 'issueDate' }, message: errors.issueDate })
  }
  if (
    values.dueDate !== '' &&
    parseIsoDate(values.dueDate) === null &&
    errors.dueDate !== undefined
  ) {
    blocking.push({ anchor: { kind: 'dueDate' }, message: errors.dueDate })
  }

  for (let [index, row] of values.items.entries()) {
    if (isBlank(row)) continue
    let name = rowLabel(row, index)
    if (!readsAsNumber(row.quantity)) {
      blocking.push({
        anchor: { column: 'quantity', index, kind: 'item' },
        message: `${ITEM_COLUMNS.quantity} u položky ${name}: ${ITEM_ERRORS.unreadableQuantity}`,
      })
    }
    if (!readsAsNumber(row.unitPrice)) {
      blocking.push({
        anchor: { column: 'unitPrice', index, kind: 'item' },
        message: `${ITEM_COLUMNS.unitPrice} u položky ${name}: ${ITEM_ERRORS.unreadablePrice}`,
      })
    }
  }

  return blocking
}

/**
 * The draft as it will be stored, or `null` when the values cannot be a row at all.
 *
 * The line this draws is the schema's, not the invoice's. A draft with no customer, no
 * description and no items is stored and left to `assertIssuable`; a blank issue date has
 * nowhere to go (`invoices.issue_date` is `NOT NULL` and the year filter is derived from
 * it), and neither has an unreadable quantity or price. Those two could only be stored by
 * writing them as `0`, which is the one reading the design rules out: *"Nula je tvrzení
 * („je to zdarma"), pomlčka je přiznání („neumím to spočítat")"* — `Chybový stav pole`,
 * 5. 8. 2026. So the save refuses rather than invent a figure.
 *
 * Every number is recomputed here rather than believed. A stale or tampered client must
 * not be able to produce an invoice whose arithmetic does not add up.
 */
export function buildInvoiceDraft(
  values: InvoiceFormValues,
  settings: Settings,
): InvoiceDraft | null {
  let issueDate = parseIsoDate(values.issueDate)
  if (issueDate === null) return null

  // Blank means "use the default term", the same as the Apps Script version.
  let dueDate =
    values.dueDate === ''
      ? issueDate.add({ days: settings.invoice.dueDays })
      : parseIsoDate(values.dueDate)
  if (dueDate === null) return null

  let items: InvoiceItem[] = []
  let position = 0

  for (let row of values.items) {
    if (isBlank(row)) continue
    if (!readsAsNumber(row.quantity) || !readsAsNumber(row.unitPrice)) return null

    let quantity = parseDecimal(row.quantity)
    let unitPrice = parseAmount(row.unitPrice)

    position += 1
    items.push({
      description: row.description,
      position,
      quantity,
      total: lineTotal(quantity, unitPrice),
      /*
       * Empty stays empty. A paušál, a grant or a gift has no unit of measure, and
       * "1 ks" of one would be invented — the design settled that a line may carry
       * none, and a blank MJ simply does not print. The select offers `—` for it.
       */
      unit: row.unit,
      unitPrice,
    })
  }

  return {
    customer: values.customer,
    customerId: values.customerId === '' ? null : values.customerId,
    delivery: readInvoiceDelivery(values.delivery),
    deliveryEmail: values.deliveryEmail,
    dueDate,
    issueDate,
    items,
    note: values.note,
    orderNumber: values.orderNumber,
    payment: readInvoicePayment(values.payment),
    rounding: readRounding(values.rounding),
  }
}

/**
 * What a stored draft still lacks before it can be issued, each with the field it belongs to.
 *
 * The draft goes back through `toFormValues` rather than growing a second rule set, so the
 * doklad names what the form would have said beside the field. `Zpětná vazba 9g` is what asks for
 * it up front: the screen *"ohlásí předem vše, co ví z dat (chybějící adresa, prázdná
 * faktura, storno)"* — and the same list is what `assertIssuable` refuses with, so the
 * banner and the refusal cannot say different things.
 */
export function missingBeforeIssueProblems(
  invoice: Invoice,
  settings: Settings,
): InvoiceFormProblem[] {
  return listInvoiceFormProblems(checkInvoiceForm(toFormValues(invoice), settings))
}

/** The same list without its fields, for the doklad and for `assertIssuable`'s refusal. */
export function missingBeforeIssue(invoice: Invoice, settings: Settings): string[] {
  return missingBeforeIssueProblems(invoice, settings).map((problem) => problem.message)
}

/** Fills the form from an existing invoice, for the edit screen. */
export function toFormValues(invoice: Invoice): InvoiceFormValues {
  return {
    customer: { ...invoice.customer },
    customerId: invoice.customerId ?? '',
    delivery: invoice.delivery,
    deliveryEmail: invoice.deliveryEmail,
    dueDate: invoice.dueDate.toString(),
    // Derived back from the two stored dates, since the term itself is not stored.
    dueDays: String(invoice.issueDate.until(invoice.dueDate, { largestUnit: 'day' }).days),
    issueDate: invoice.issueDate.toString(),
    items: invoice.items.map((item) => ({
      description: item.description,
      quantity: String(item.quantity),
      unit: item.unit,
      unitPrice: (item.unitPrice / 100).toFixed(2),
    })),
    note: invoice.note,
    orderNumber: invoice.orderNumber,
    payment: invoice.payment,
    rounding: invoice.rounding,
  }
}

/**
 * A blank form for a new invoice, dated today with the term that applies.
 *
 * When a customer is given — "Nová faktura" from their detail page — their billing
 * details are copied in and their agreed payment term wins over the association's
 * default. Both stay editable: the copy is a starting point, not a binding.
 */
export function createEmptyFormValues(
  issueDate: Temporal.PlainDate,
  settings: Settings,
  customer?: Customer,
): InvoiceFormValues {
  let dueDays = customer?.dueDays ?? settings.invoice.dueDays

  return {
    customer:
      customer === undefined
        ? { city: '', identificationNumber: '', name: '', street: '', taxNumber: '', zip: '' }
        : toBillingParty(customer),
    customerId: customer?.id ?? '',
    // The customer knows three routes and the document two — see `toInvoiceDelivery`.
    delivery: customer === undefined ? 'email' : toInvoiceDelivery(customer.delivery),
    // Proposed from the customer, and editable — the delivery address belongs to
    // them, but this one invoice may need to go somewhere else.
    deliveryEmail: customer?.email ?? '',
    dueDate: issueDate.add({ days: dueDays }).toString(),
    dueDays: String(dueDays),
    issueDate: issueDate.toString(),
    // Empty, not one blank row: `9c/6` draws the table with nothing in it, and the totals
    // block under it begins with the first item.
    items: [],
    note: '',
    // Deliberately not taken from the customer: a one-off is nearly always a different
    // piece of work, so a different order. The form offers their numbers, it does not pick.
    orderNumber: '',
    // Taken for the same reason as the rounding below: how somebody pays is a standing
    // preference of theirs. `5a` says so on the label — "podle odběratele, lze změnit".
    payment: customer?.payment ?? 'bank',
    // Unlike the order, this one is taken: how somebody is billed is a standing preference
    // of theirs, not a fact about one job.
    rounding: customer?.rounding ?? 'none',
  }
}

/**
 * The same copy again, for a customer picked on a form that is already open.
 *
 * A round trip rather than a change handler, because a `<select>` cannot fill the fields
 * beside it without JavaScript and a picker that silently did nothing would be worse than
 * a button. Everything typed elsewhere survives; what moves is the billing block and the
 * standing preferences, and it is the same set `createEmptyFormValues` takes above —
 * written twice, the two drift, and the invoice is billed by whoever was picked first.
 *
 * The block moves whole, over whatever stands in it. Keeping the fields somebody had
 * already filled would compose the party out of two records — one customer's name beside
 * another's IČO — and half a party is not a party; on a document that is billed and filed,
 * that is a fault rather than an inconvenience.
 *
 * The term is the one exception, and only in its fallback: a customer with no agreed term
 * leaves whatever the form already says, because the association's default is already in
 * there and reaching past it to `settings` would undo an edit.
 */
export function applyPickedCustomer(
  values: InvoiceFormValues,
  customers: readonly Customer[],
): InvoiceFormValues {
  let picked = customers.find((candidate) => candidate.id === values.customerId)
  if (picked === undefined) {
    /*
     * "— bez uloženého odběratele —": drop the link and keep what was typed. What stays is
     * everything the form shows and lets somebody change — the billing block, the two
     * segmented controls, the term — so carrying it over proposes rather than decides.
     *
     * Rounding is neither shown nor changeable, and it comes from a record this party does
     * not have. Left standing it would bill somebody nobody has agreed anything with by an
     * agreement made with somebody else, and there is no control through which to notice.
     * A party with no record has no rounding — the same sentence a form opened without a
     * customer already follows.
     */
    return { ...values, customerId: '', rounding: 'none' }
  }

  return {
    ...values,
    customer: toBillingParty(picked),
    // `5a` labels delivery "podle odběratele", and the main button names itself from it —
    // reading one customer's route on an invoice to another is how the button ends up
    // lying about its own act.
    delivery: toInvoiceDelivery(picked.delivery),
    // Part of the block rather than a preference: left standing it is the previous
    // customer's address, and the document goes there. The field says of itself that it is
    // taken from the customer, so it reads as settled and nothing further along asks again.
    deliveryEmail: picked.email,
    dueDays: picked.dueDays === null ? values.dueDays : String(picked.dueDays),
    payment: picked.payment,
    // No control anywhere on the form, so the block under the items is the only place this
    // shows at all — and it shows by changing shape, not by naming a value. Left behind, it
    // is a figure nobody can see is the wrong customer's, and it is what gets stored.
    rounding: picked.rounding,
  }
}

/**
 * The form after the register found the party — the round trip's half of `9c/5`.
 *
 * Only the billing block moves. The link to a stored customer stays as it is, because what the
 * register sends is a copy for this document and not a record, and so do the delivery, the terms
 * and the rounding: those are agreements with somebody, and the register knows nothing of them.
 */
export function applyRegistryParty(
  values: InvoiceFormValues,
  party: RegisteredParty,
): InvoiceFormValues {
  return { ...values, customer: fillFromRegistry(values.customer, party) }
}
