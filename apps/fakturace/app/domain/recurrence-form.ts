import { tied } from '@vednemesicnik/ui/public/typography.ts'
import * as schema from 'remix/data-schema'
import * as formSchema from 'remix/data-schema/form-data'

import { parseIsoDate } from './dates.ts'
import type { Invoice } from './invoice.ts'
import { ITEM_ERRORS } from './public/invoice-items.ts'
import {
  formatAmount,
  lineTotal,
  parseAmount,
  parseDecimal,
  readsAsNumber,
  quantityForField,
} from './public/money.ts'
import {
  MOST_ISSUES,
  type RecurrenceEnd,
  type RecurrenceItem,
  type RecurrencePeriod,
  type RecurrencePlan,
  type RecurrencePlanDraft,
} from './recurrence.ts'

/**
 * The rule editor's form: reading it, validating it, and turning it into a draft.
 *
 * Same two-stage shape as `invoice-form.ts` and for the same reason — `formSchema.object` is good
 * at pulling typed values out of `FormData` but is flat, and the rules that matter here
 * span fields: an end date that precedes the first issue, a count of zero.
 *
 * ## Why the whole schedule is one form and one save
 *
 * The design's note on `1i`: *"každé číslo, které se dole vypisuje […] má nad sebou
 * ovladač, který ho určuje"*. Period, first issue, items and ending are decided together
 * because they only mean anything together — a period without an anchor has no dates in
 * it, and "zbývá 12 z 12" is a reading of all four at once.
 *
 * What is deliberately **not** here is everything the store owns: how many invoices the
 * plan has already written, whether somebody paused it, and its identity. Saving a changed
 * price must not reset the countdown or restart a paused plan — see `RecurrencePlanDraft`.
 */

const TEXT = schema.defaulted(schema.string(), '').transform((value) => value.trim())
const TEXT_LIST = schema.defaulted(schema.array(schema.string()), [])

/**
 * Item rows are repeated field names in document order, exactly as on the invoice form,
 * and they rest on the same invariant: every row submits all four fields, always. The unit
 * is a `<select>` rather than a free-text box, and a select always submits — which is what
 * keeps the four parallel arrays paired.
 */
const recurrenceFormSchema = formSchema.object({
  descriptions: formSchema.fields(TEXT_LIST, { name: 'item.description' }),
  endCount: formSchema.field(TEXT, { name: 'end.count' }),
  endKind: formSchema.field(TEXT, { name: 'end.kind' }),
  endOn: formSchema.field(TEXT, { name: 'end.on' }),
  name: formSchema.field(TEXT),
  orderNumber: formSchema.field(TEXT),
  outcome: formSchema.field(TEXT),
  period: formSchema.field(TEXT),
  quantities: formSchema.fields(TEXT_LIST, { name: 'item.quantity' }),
  startsOn: formSchema.field(TEXT),
  unitPrices: formSchema.fields(TEXT_LIST, { name: 'item.unitPrice' }),
  units: formSchema.fields(TEXT_LIST, { name: 'item.unit' }),
})

/** One item row exactly as it was typed. */
export type RecurrenceItemFormValues = {
  description: string
  quantity: string
  unit: string
  unitPrice: string
}

/**
 * The form exactly as it was submitted — every value still a string.
 *
 * Re-rendering after a validation failure hands these straight back to the inputs, so a
 * rule with eight lines does not have to be retyped because the end date was wrong.
 *
 * `endCount` and `endOn` survive a switch to another ending on purpose: the design draws
 * all three endings at once, the unchosen ones dimmed, so flipping between them and back
 * must not eat what was typed.
 */
export type RecurrenceFormValues = {
  endCount: string
  endKind: string
  endOn: string
  items: RecurrenceItemFormValues[]
  name: string
  orderNumber: string
  outcome: string
  period: string
  startsOn: string
}

export type RecurrenceFormErrors = {
  endCount?: string
  endOn?: string
  /** What is wrong with the items taken together. */
  allItems?: string
  /** Parallel to `values.items`. */
  items: Partial<Record<keyof RecurrenceItemFormValues, string>>[]
  name?: string
  period?: string
  startsOn?: string
}

export type RecurrenceValidationResult =
  | { draft: RecurrencePlanDraft; ok: true }
  | { errors: RecurrenceFormErrors; ok: false }

const PERIODS: RecurrencePeriod[] = ['monthly', 'quarterly', 'half-yearly', 'yearly']

function isPeriod(value: string): value is RecurrencePeriod {
  return (PERIODS as string[]).includes(value)
}

export function createEmptyRecurrenceItem(unit: string): RecurrenceItemFormValues {
  return { description: '', quantity: '1', unit, unitPrice: '' }
}

export function noRecurrenceErrors(): RecurrenceFormErrors {
  return { items: [] }
}

export function hasRecurrenceErrors(errors: RecurrenceFormErrors): boolean {
  return (
    errors.allItems !== undefined ||
    errors.endCount !== undefined ||
    errors.endOn !== undefined ||
    errors.name !== undefined ||
    errors.period !== undefined ||
    errors.startsOn !== undefined ||
    errors.items.some((item) => Object.keys(item).length > 0)
  )
}

/** Reads the submitted form. Never throws — every value is optional at this stage. */
export function readRecurrenceForm(source: FormData | URLSearchParams): RecurrenceFormValues {
  let raw = schema.parse(recurrenceFormSchema, source)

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

  return {
    endCount: raw.endCount,
    endKind: raw.endKind,
    endOn: raw.endOn,
    items: items.length === 0 ? [createEmptyRecurrenceItem('')] : items,
    name: raw.name,
    orderNumber: raw.orderNumber,
    outcome: raw.outcome,
    period: raw.period,
    startsOn: raw.startsOn,
  }
}

/** A row nobody filled in at all. Trailing blanks are dropped, not reported. */
function isBlank(item: RecurrenceItemFormValues): boolean {
  return (
    item.description === '' &&
    item.unitPrice === '' &&
    (item.quantity === '' || item.quantity === '1') &&
    (item.unit === '' || item.unit === 'ks')
  )
}

/**
 * Turns submitted values into a draft, or into messages to show beside the fields that
 * caused them.
 *
 * Every number is recomputed here rather than believed — the same rule the invoice form
 * follows, and it matters more here: this rule will run unattended for a year.
 */
export function validateRecurrenceForm(values: RecurrenceFormValues): RecurrenceValidationResult {
  let errors = noRecurrenceErrors()

  // Required, unlike on the invoice: the list tells rules apart by their names.
  if (values.name === '') {
    errors.name = tied`Zadejte název pravidla.`
  }

  if (!isPeriod(values.period)) {
    errors.period = tied`Vyberte četnost.`
  }

  let startsOn = parseIsoDate(values.startsOn)
  if (startsOn === null) {
    errors.startsOn =
      values.startsOn === ''
        ? tied`Zadejte datum prvního vystavení ve tvaru dd.mm.rrrr.`
        : tied`Zadejte platné datum prvního vystavení ve tvaru dd.mm.rrrr.`
  }

  let end = readEnd(values, startsOn, errors)

  let items: RecurrenceItem[] = []
  let position = 0

  for (let [index, row] of values.items.entries()) {
    errors.items[index] = {}
    if (isBlank(row)) continue

    let rowErrors = errors.items[index]
    let quantity = parseDecimal(row.quantity)
    let unitPrice = parseAmount(row.unitPrice)

    if (row.description === '') {
      rowErrors.description = ITEM_ERRORS.emptyDescription
    }
    /* Same order and the same reason as `checkInvoiceForm`: text that is not a number has to
       say that, not "musí být kladné". The sentences themselves are shared — one table's rows
       and another's ask the same three questions. */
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

    if (Object.keys(rowErrors).length > 0) continue

    position += 1
    items.push({
      description: row.description,
      position,
      quantity,
      /*
       * Empty stays empty. A paušál, a grant or a gift has no unit of measure, and
       * "1 ks" of one would be invented — the design settled that a line may carry
       * none, and a blank MJ simply does not print. The select offers `—` for it.
       */
      unit: row.unit,
      unitPrice,
    })
  }

  let filledRows = values.items.filter((row) => !isBlank(row)).length
  if (filledRows === 0) {
    errors.allItems = tied`Přidejte alespoň jednu položku.`
    // Said at the field as well, which is where the focus goes.
    errors.items[0] = { description: ITEM_ERRORS.emptyDescription }
  }

  let total = items.reduce((sum, item) => sum + lineTotal(item.quantity, item.unitPrice), 0)
  if (filledRows > 0 && items.length === filledRows && !(total > 0)) {
    errors.allItems = tied`Upravte položky tak, aby součet nebyl nulový.`
  }

  if (hasRecurrenceErrors(errors) || end === null || startsOn === null) {
    return { errors, ok: false }
  }

  return {
    draft: {
      end,
      items,
      name: values.name,
      orderNumber: values.orderNumber,
      outcome: values.outcome === 'draft' ? 'draft' : 'issued',
      period: isPeriod(values.period) ? values.period : 'monthly',
      startsOn,
    },
    ok: true,
  }
}

/**
 * The three answers a schedule is made of, or null while any of them is unanswered.
 *
 * Separate from `validateRecurrenceForm` because the dates the editor prints under the
 * controls are a reading of these three and of nothing else. Going through the full
 * validation would blank the schedule the moment somebody cleared the name — a field the
 * calendar has never heard of.
 */
export function readSchedule(values: RecurrenceFormValues): RecurrenceSchedule | null {
  let startsOn = parseIsoDate(values.startsOn)
  if (startsOn === null || !isPeriod(values.period)) return null

  let end = readEnd(values, startsOn, noRecurrenceErrors())
  if (end === null) return null

  return { end, period: values.period, startsOn }
}

export type RecurrenceSchedule = {
  end: RecurrenceEnd
  period: RecurrencePeriod
  startsOn: Temporal.PlainDate
}

/**
 * Which of the three endings was chosen, with only that one's field read.
 *
 * The other two keep whatever was typed in them and are not judged for it: a plan ending
 * after twelve invoices must not be refused because the date box beside it, which nothing
 * will read, is empty.
 */
function readEnd(
  values: RecurrenceFormValues,
  startsOn: Temporal.PlainDate | null,
  errors: RecurrenceFormErrors,
): RecurrenceEnd | null {
  if (values.endKind === 'after-count') {
    let count = Number(values.endCount)
    if (!Number.isInteger(count) || count < 1 || count > MOST_ISSUES) {
      errors.endCount = tied`Zadejte celé číslo větší než nula.`
      return null
    }

    return { count, kind: 'after-count' }
  }

  if (values.endKind === 'on-date') {
    let on = parseIsoDate(values.endOn)
    if (on === null) {
      errors.endOn =
        values.endOn === ''
          ? tied`Zadejte datum konce ve tvaru dd.mm.rrrr.`
          : tied`Zadejte platné datum konce ve tvaru dd.mm.rrrr.`
      return null
    }
    // Not a plan at all, but an empty one: it would fire never and read as a mistake
    // nobody made on purpose.
    if (startsOn !== null && Temporal.PlainDate.compare(on, startsOn) < 0) {
      errors.endOn = tied`Datum konce nesmí předcházet prvnímu vystavení.`
      return null
    }

    return { kind: 'on-date', on }
  }

  return { kind: 'when-switched-off' }
}

/** Fills the form from a saved rule, for the editor. */
export function toRecurrenceFormValues(plan: RecurrencePlan): RecurrenceFormValues {
  return {
    endCount: plan.end.kind === 'after-count' ? String(plan.end.count) : '',
    endKind: plan.end.kind,
    endOn: plan.end.kind === 'on-date' ? plan.end.on.toString() : '',
    items: plan.items.map((item) => ({
      description: item.description,
      quantity: quantityForField(item.quantity),
      unit: item.unit,
      unitPrice: formatAmount(item.unitPrice),
    })),
    name: plan.name,
    orderNumber: plan.orderNumber,
    outcome: plan.outcome,
    period: plan.period,
    startsOn: plan.startsOn.toString(),
  }
}

/**
 * The rule an invoice would become — the design's `1h`, before anybody has saved anything.
 *
 * A copy, taken once, and the design is emphatic about what that means: *"Vybraná faktura
 * se nezmění ani nepřestane platit — pravidlo si z ní obsah jen zkopíruje."* Nothing links
 * the two afterwards, which is the point — a rule derived from last year's document would
 * disagree with itself at the first price change.
 *
 * The two blanks are the two the invoice cannot answer. *"Z faktury ji vyčíst nelze"* is
 * true of the period, and just as true of the first issue: a document dated 2. 7. says
 * nothing about which day of the month the rhythm should hang off.
 *
 * The name is the first line, because that is the sentence somebody would use for this
 * arrangement out loud. The number is the fallback for an invoice whose first line is
 * blank — nameless is not an option, since the list tells rules apart by name.
 */
export function recurrenceFormValuesFromInvoice(invoice: Invoice): RecurrenceFormValues {
  let first = invoice.items[0]

  return {
    ...emptyRecurrenceFormValues(''),
    items: invoice.items.map((item) => ({
      description: item.description,
      quantity: quantityForField(item.quantity),
      unit: item.unit,
      unitPrice: formatAmount(item.unitPrice),
    })),
    name:
      first === undefined || first.description === ''
        ? `Opakování faktury ${invoice.number ?? ''}`.trim()
        : first.description,
    // Carried across like the lines are: the rule takes over billing the same work, so it
    // bills it under the same order until somebody renews it.
    orderNumber: invoice.orderNumber,
  }
}

/**
 * Whether a rule may be built from the invoice. A draft or a cancelled one would hand it items that
 * never applied to anybody, and the items of a corrective document are a difference.
 */
export function isRecurrenceSource({ series, status }: Invoice): boolean {
  return series === 'invoice' && (status === 'issued' || status === 'sent')
}

/** The invoices a rule may be built from, the newest first. */
export function recurrenceSources(invoices: readonly Invoice[]): Invoice[] {
  return invoices
    .filter(isRecurrenceSource)
    .toSorted((left, right) => Temporal.PlainDate.compare(right.issueDate, left.issueDate))
}

/**
 * A blank rule, in the state the design's `1h` shows it in: period and first issue
 * unanswered.
 *
 * Neither is guessed. They are the two the design says cannot be read off anything —
 * *"Z faktury ji vyčíst nelze"* — and a default month starting today would be a schedule
 * somebody agreed to by not noticing it.
 */
export function emptyRecurrenceFormValues(unit: string): RecurrenceFormValues {
  return {
    endCount: '',
    endKind: 'when-switched-off',
    endOn: '',
    items: [createEmptyRecurrenceItem(unit)],
    name: '',
    orderNumber: '',
    outcome: 'issued',
    period: '',
    startsOn: '',
  }
}
