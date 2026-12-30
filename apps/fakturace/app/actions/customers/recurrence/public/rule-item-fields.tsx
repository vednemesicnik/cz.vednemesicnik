import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldSelect } from '@vednemesicnik/ui/public/field-select/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { RepeatedFieldHead } from '@vednemesicnik/ui/public/repeated-field-head/component.tsx'
import { RepeatedFieldsCardTitle } from '@vednemesicnik/ui/public/repeated-fields-card-title/component.tsx'
import { RepeatedFieldsCard } from '@vednemesicnik/ui/public/repeated-fields-card/component.tsx'
import { RepeatedFields } from '@vednemesicnik/ui/public/repeated-fields/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { ITEM_COLUMNS } from '../../../../domain/public/invoice-items.ts'
import {
  formatAmountWithCurrency,
  lineTotal,
  parseAmount,
  parseDecimal,
  readsAsNumber,
  type Rounding,
  roundTotal,
} from '../../../../domain/public/money.ts'
import {
  hasMark,
  RECURRENCE_MARKS,
  type RecurrenceMark,
} from '../../../../domain/public/recurrence-marks.ts'
import { fillTemplate } from '../../../../domain/public/template.ts'
import { NO_UNIT_LABEL, startingUnit, unitOptions } from '../../../../domain/public/units.ts'
import { SAMPLE_CHANGE_EVENT, type ScheduleSample } from './rule-schedule-change.ts'

type ItemValues = { description: string; quantity: string; unit: string; unitPrice: string }
type ItemErrors = Partial<Record<keyof ItemValues, string>>

export type RuleItemFieldsProps = {
  /** Parallel to `items`: why a field was refused. */
  errors: ItemErrors[]
  /** Whether the first refused field of the whole form is one of these, and takes the focus. */
  isFocused: boolean
  items: ItemValues[]
  /** How the customer's invoices round off. */
  rounding: Rounding
  sample: ScheduleSample | null
  units: string[]
}

type Row = ItemValues & { errors: ItemErrors; key: number }

const MARK_LABELS: Record<RecurrenceMark, { accusative: string; label: string }> = {
  ctvrtleti: { accusative: 'čtvrtletí', label: 'Čtvrtletí' },
  mesic: { accusative: 'měsíc', label: 'Měsíc' },
  obdobi: { accusative: 'období', label: 'Období' },
  rok: { accusative: 'rok', label: 'Rok' },
}

const FOCUS_ORDER = ['description', 'quantity', 'unitPrice'] as const

const marksStyle = css({ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '8px' })

const marksLabelStyle = css({
  color: 'var(--text-tertiary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
})

const previewStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  margin: 0,
  overflowWrap: 'anywhere',

  '& strong': { color: 'var(--text-primary)', fontWeight: 'var(--font-weight-medium)' },
})

const figuresStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: '12px',
  gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
})

/* As tall as the inputs beside it, so its figure stands on their line. */
const lineTotalStyle = css({
  alignItems: 'center',
  color: 'var(--text-primary)',
  display: 'flex',
  fontWeight: 'var(--font-weight-semibold)',
  minHeight: '42px',
})

const totalStyle = css({
  color: 'var(--text-primary)',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: 'var(--font-size-sm)',
  gap: '4px 16px',
  justifyContent: 'space-between',
  lineHeight: 'var(--line-height-sm)',
  margin: '4px 0 0',
})

/** A dash for a number that cannot be read, since nought would pass for a price. */
function amountOf(row: Row): number | null {
  return readsAsNumber(row.quantity) && readsAsNumber(row.unitPrice)
    ? lineTotal(parseDecimal(row.quantity), parseAmount(row.unitPrice))
    : null
}

/**
 * The items of a standing order, a card for each (`1i`): the description with the buttons for its
 * marks and the text the next invoice will carry, then the figures.
 *
 * Without the runtime every button sends the form with an `intent` the server answers by drawing the
 * cards again; a mark then lands at the end of the description, since a page with no script knows no
 * caret.
 */
export const RuleItemFields = clientEntry(
  import.meta.url,
  function RuleItemFields(handle: Handle<RuleItemFieldsProps>) {
    let nextKey = 0
    let rows: Row[] = handle.props.items.map((item, index) => ({
      ...item,
      errors: handle.props.errors[index] ?? {},
      key: nextKey++,
    }))
    let sample = handle.props.sample
    /* The descriptions somebody has been in, whose caret says where a mark goes. */
    let visited = new Set<number>()
    let focusedId = handle.props.isFocused ? firstRefused() : undefined

    function fieldId(row: Row, field: string): string {
      return `item-${row.key}-${field}`
    }

    function firstRefused(): string | undefined {
      for (let row of rows) {
        let field = FOCUS_ORDER.find((name) => row.errors[name] !== undefined)
        if (field !== undefined) return fieldId(row, field)
      }
      return undefined
    }

    function focus(id: string): void {
      handle.queueTask(() => document.getElementById(id)?.focus())
    }

    function add(): void {
      let row: Row = {
        description: '',
        errors: {},
        key: nextKey++,
        quantity: '1',
        unit: startingUnit(handle.props.units),
        unitPrice: '',
      }
      rows = [...rows, row]
      handle.update()
      focus(fieldId(row, 'description'))
    }

    function remove(row: Row): void {
      let index = rows.indexOf(row)
      rows = rows.filter((candidate) => candidate !== row)
      handle.update()
      let next = rows[Math.min(index, rows.length - 1)]
      if (next !== undefined) focus(fieldId(next, 'description'))
    }

    function insertMark(row: Row, mark: RecurrenceMark): void {
      let input = document.getElementById(fieldId(row, 'description'))
      if (!(input instanceof HTMLInputElement)) return

      let end = input.value.length
      let isVisited = visited.has(row.key)
      input.setRangeText(
        `{${mark}}`,
        isVisited ? (input.selectionStart ?? end) : end,
        isVisited ? (input.selectionEnd ?? end) : end,
        'end',
      )
      input.focus()
      row.description = input.value
      handle.update()
    }

    function followSample(node: HTMLElement, signal: AbortSignal): void {
      node.closest('form')?.addEventListener(
        SAMPLE_CHANGE_EVENT,
        (event) => {
          sample = (event as CustomEvent<ScheduleSample | null>).detail
          handle.update()
        },
        { signal },
      )
    }

    function input(row: Row, field: 'description' | 'quantity' | 'unitPrice') {
      let id = fieldId(row, field)
      return (
        <FieldInput
          autocomplete="off"
          autofocus={id === focusedId || undefined}
          defaultValue={row[field]}
          inputMode={field === 'description' ? undefined : 'decimal'}
          mix={[
            on<HTMLInputElement, 'input'>('input', (event) => {
              row[field] = event.currentTarget.value
              handle.update()
            }),
            on<HTMLInputElement, 'focus'>('focus', () => {
              if (field === 'description') visited.add(row.key)
            }),
          ]}
          name={`item.${field}`}
        />
      )
    }

    return () => {
      let { rounding, units } = handle.props
      let isOnly = rows.length === 1
      let total = rows.reduce((sum, row) => sum + (amountOf(row) ?? 0), 0)

      return (
        <>
          <RepeatedFields mix={ref(followSample)}>
            {rows.map((row, index) => {
              let number = index + 1
              let title = (
                <RepeatedFieldsCardTitle>{tied`Položka ${number}`}</RepeatedFieldsCardTitle>
              )
              let amount = amountOf(row)

              return (
                <RepeatedFieldsCard key={row.key}>
                  {isOnly ? (
                    <div class="vdm-sr-only">{title}</div>
                  ) : (
                    <RepeatedFieldHead>
                      {title}
                      <Button
                        aria-label={tied`Odebrat položku ${number}`}
                        formNoValidate
                        mix={on('click', (event) => {
                          event.preventDefault()
                          remove(row)
                        })}
                        name="intent"
                        size="sm"
                        type="submit"
                        value={`remove-item:${index}`}
                        variant="ghost"
                      >
                        Odebrat
                      </Button>
                    </RepeatedFieldHead>
                  )}
                  <Field error={row.errors.description} id={fieldId(row, 'description')} isRequired>
                    <FieldLabel>{ITEM_COLUMNS.description}</FieldLabel>
                    {input(row, 'description')}
                  </Field>
                  <div
                    aria-label={tied`Vložit značku do popisu položky ${number}`}
                    mix={marksStyle}
                    role="group"
                  >
                    <span aria-hidden="true" mix={marksLabelStyle}>{tied`Vložit značku`}</span>
                    {RECURRENCE_MARKS.map((mark) => (
                      <Button
                        aria-label={tied`Vložit ${MARK_LABELS[mark].accusative} do popisu položky ${number}`}
                        formNoValidate
                        key={mark}
                        mix={on('click', (event) => {
                          event.preventDefault()
                          insertMark(row, mark)
                        })}
                        name="intent"
                        size="sm"
                        type="submit"
                        value={`mark:${index}:${mark}`}
                        variant="outline"
                      >
                        {MARK_LABELS[mark].label}
                      </Button>
                    ))}
                  </div>
                  <DescriptionPreview description={row.description} sample={sample} />
                  <div mix={figuresStyle}>
                    <Field error={row.errors.quantity} id={fieldId(row, 'quantity')}>
                      <FieldLabel>{ITEM_COLUMNS.quantity}</FieldLabel>
                      {input(row, 'quantity')}
                    </Field>
                    <Field id={fieldId(row, 'unit')}>
                      <FieldLabel>{ITEM_COLUMNS.unit}</FieldLabel>
                      <FieldSelect
                        mix={on<HTMLSelectElement, 'change'>('change', (event) => {
                          row.unit = event.currentTarget.value
                        })}
                        name="item.unit"
                      >
                        <option selected={row.unit === ''} value="">
                          {NO_UNIT_LABEL}
                        </option>
                        {unitOptions(units, row.unit).map((unit) => (
                          <option key={unit} selected={unit === row.unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </FieldSelect>
                    </Field>
                    <Field error={row.errors.unitPrice} id={fieldId(row, 'unitPrice')}>
                      <FieldLabel>{tied`${ITEM_COLUMNS.unitPrice}`}</FieldLabel>
                      {input(row, 'unitPrice')}
                    </Field>
                    <Field id={fieldId(row, 'total')}>
                      <FieldLabel>Celkem</FieldLabel>
                      <output id={fieldId(row, 'total')} mix={lineTotalStyle}>
                        {amount === null ? (
                          '—'
                        ) : (
                          <TabularFigure>{formatAmountWithCurrency(amount)}</TabularFigure>
                        )}
                      </output>
                    </Field>
                  </div>
                </RepeatedFieldsCard>
              )
            })}
            <Button
              formNoValidate
              mix={on('click', (event) => {
                event.preventDefault()
                add()
              })}
              name="intent"
              size="sm"
              type="submit"
              value="add-item"
              variant="outline"
            >
              Přidat položku
            </Button>
          </RepeatedFields>
          <p mix={totalStyle}>
            <span>{tied`Celkem za jednu fakturu`}</span>
            <strong>
              <TabularFigure>{formatAmountWithCurrency(roundTotal(total, rounding))}</TabularFigure>
            </strong>
          </p>
        </>
      )
    }
  },
)

/** The description as the next invoice will carry it, once a mark in it and the dates are known. */
function DescriptionPreview(
  handle: Handle<{ description: string; sample: ScheduleSample | null }>,
) {
  return () => {
    let { description, sample } = handle.props
    if (description.trim() === '') return null
    if (!hasMark(description)) {
      return (
        <p mix={previewStyle}>
          {tied`Text bude na každé faktuře stejný. Chcete-li ho měnit podle termínu, vložte značku.`}
        </p>
      )
    }
    if (sample === null) return null
    return (
      <p mix={previewStyle}>
        <strong>{tied`Na faktuře z ${sample.day}`}</strong>
        <br />
        {fillTemplate(description, sample.marks)}
      </p>
    )
  }
}
