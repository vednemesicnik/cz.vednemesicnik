import type { Handle, SerializableProps } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import type { ItemErrorField } from '../../../../domain/public/invoice-items.ts'
import { ITEM_COLUMNS, ITEM_ERROR_FIELDS } from '../../../../domain/public/invoice-items.ts'
import {
  formatAmountWithCurrency,
  lineTotal,
  parseAmount,
  parseDecimal,
  readsAsNumber,
} from '../../../../domain/public/money.ts'
import { NO_UNIT_LABEL, unitOptions } from '../../../../domain/public/units.ts'
import {
  destructiveRowActionButton,
  ghostButton,
  secondaryButton,
} from '../../../../ui/public/button.ts'
import { inputStyle, quietInputStyle, rowErrorStyle } from '../../../../ui/public/input-style.ts'
import type { MarkExample } from '../../../../ui/recurrence-labels.ts'

/**
 * The lines a standing order bills, every time it fires.
 *
 * Nearly the invoice's items table and deliberately not shared with it: an invoice line
 * carries a stored `total` and this one does not — a plan is not a document, and the
 * arithmetic is done at issue. What this table adds is the mark vocabulary, because a
 * recurring description is the one place in the app where `{mesic}` means something.
 *
 * The server renders this same component, so there is no second copy of the markup.
 * Before hydration *Přidat řádek* and *×* are ordinary submits and the server does the
 * work; after it the rows change locally and the totals follow every keystroke. Same two
 * rules as the invoice island, and the long version lives there: every field rendered
 * with a `value` prop calls `handle.update()`, because leaving it out is what wipes the
 * keystroke, and every handler writes into the row object *before* it calls, because that
 * is what keeps the caret where the person left it.
 *
 * ## The mark buttons, and what they do without script
 *
 * Hydrated, they insert at the caret of whichever description was last focused — which is
 * what "Vložit do popisu" means and what makes them worth having. There is no caret and no
 * focus on a page that never ran any script, so unhydrated they stay submits and the
 * server appends the mark to the first line. That is not the same act, but it is a
 * truthful one: the mark lands somewhere visible, in a field that is plain text, and the
 * legend underneath says what each one will become. Nothing here is only reachable by
 * clicking.
 */

type ItemRow = {
  description: string
  key: string
  quantity: string
  unit: string
  unitPrice: string
}

interface RecurrenceItemsProps extends SerializableProps {
  /** The mark legend, worked out on the server from this rule's own first issue. */
  marks: MarkExample[]
  rows: ItemRow[]
  /** Parallel to `rows` — a message per field, or nothing. */
  rowErrors: Partial<Record<'description' | 'quantity' | 'unitPrice', string>>[]
  units: string[]
}

const tableStyle = css({
  borderCollapse: 'collapse',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  width: '100%',

  /* What a cell's own block takes over, though this selector weighs more. */
  '@layer defaults': {
    '& td': { padding: '3px 4px' },
    '& th': { textAlign: 'start' },
  },

  '& th': {
    borderBottom: '1px solid var(--color-line-control)',
    color: 'var(--color-ink-soft)',
    fontSize: 'var(--font-size-3xs)',
    fontWeight: 400,
    lineHeight: 'var(--line-height-3xs)',
    padding: '0 4px 6px',
  },

  '& td': {
    borderBottom: '1px solid var(--color-divider)',
    verticalAlign: 'middle',
  },

  '& input, & select': {
    width: '100%',
  },
})

const numericHeadStyle = css({ textAlign: 'end' })

const narrowColumnStyle = css({ whiteSpace: 'nowrap', width: '84px' })

const numericInputStyle = css({ textAlign: 'end' })

const numericCellStyle = css({ textAlign: 'end' })

const lineTotalStyle = css({ fontWeight: 600, textAlign: 'end' })

/* The dash carries the same red as the value that caused it. */
const unreadableTotalStyle = css({ color: 'var(--color-danger-ink)' })

const footStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  marginTop: '9px',
})

const noteStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

const totalStyle = css({
  fontSize: 'var(--font-size-xs)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-xs)',
  marginLeft: 'auto',
})

const marksStyle = css({
  alignItems: 'baseline',
  borderTop: '1px solid var(--color-divider)',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  marginTop: '12px',
  paddingTop: '11px',
})

const markButtonStyle = css({
  fontFamily: 'var(--font-mono)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 500,
  height: '26px',
  lineHeight: 'var(--line-height-2xs)',
  minHeight: 0,
  padding: '0 8px',
})

/* The same literal as the button above, so the same family — a mark is copied
   character for character, which is what `--font-mono` is for. */
const markStyle = css({
  fontFamily: 'var(--font-mono)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

const legendStyle = css({
  alignItems: 'baseline',
  color: 'var(--color-ink-soft)',
  display: 'grid',
  fontSize: 'var(--font-size-2xs)',
  gap: '5px 14px',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  lineHeight: 'var(--line-height-2xs)',
  marginTop: '9px',
})

/* The pair belongs to one mark but sits in the outer grid's two columns, so the wrapper
   that carries the key must not draw a box of its own. */
const legendRowStyle = css({ display: 'contents' })

const selectStyle = css({
  background: 'var(--color-surface-raised)',
  border: '1px solid var(--color-line-control)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-text)',
  font: 'inherit',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  minHeight: '30px',
  padding: '4px 6px',
})

function emptyRow(key: string): ItemRow {
  return { description: '', key, quantity: '1', unit: 'ks', unitPrice: '' }
}

export const RecurrenceItemsIsland = clientEntry(
  import.meta.url,
  function RecurrenceItemsIsland(handle: Handle<RecurrenceItemsProps>) {
    let rows = handle.props.rows.map((row) => ({ ...row }))
    let nextKey = rows.length

    /* A copy, because each sentence is cleared by the first keystroke in its own field: it
       answered a submit, and once the value moves it answers a value nobody sent. */
    let refused = handle.props.rowErrors.map((errors) => ({ ...errors }))

    /* Which description a mark would go into. Only ever set by a real focus event, so it
       stays null until the page has been used — and null means "the first line". */
    let focused: HTMLInputElement | null = null

    /* The row whose Popis should take the caret, set by *Přidat řádek*. Same rule as the
       invoice island, where the reasoning is written out. */
    let focusKey: string | null = null

    let removeButtons = new Map<string, HTMLButtonElement>()
    let addButton: HTMLButtonElement | null = null

    function rowTotal(row: ItemRow): number {
      return lineTotal(parseDecimal(row.quantity), parseAmount(row.unitPrice))
    }

    /* A dash rather than 0,00 Kč while a number cannot be read, and a sum that holds its
       last true value rather than quietly dropping that row — the invoice island says why
       at length. */
    function reads(row: ItemRow): boolean {
      return readsAsNumber(row.quantity) && readsAsNumber(row.unitPrice)
    }

    let heldTotal = rows.reduce((sum, row) => sum + rowTotal(row), 0)

    function total(): number {
      if (rows.every(reads)) heldTotal = rows.reduce((sum, row) => sum + rowTotal(row), 0)
      return heldTotal
    }

    /**
     * Removes a row and hands the caret to the × of the row that took its place — or to
     * the last row's, or to *Přidat řádek* once a single row leaves no × rendered at all.
     * The invoice island carries the long version of why.
     */
    async function removeRow(index: number): Promise<void> {
      rows.splice(index, 1)

      let next = rows[Math.min(index, rows.length - 1)]
      await handle.update()

      let target = rows.length > 1 && next !== undefined ? removeButtons.get(next.key) : addButton
      target?.focus()
    }

    function insertMark(field: HTMLInputElement, name: string): void {
      let mark = `{${name}}`
      field.setRangeText(mark, field.selectionStart ?? 0, field.selectionEnd ?? 0, 'end')
      field.focus()

      let key = field.dataset.rowKey
      let row = rows.find((candidate) => candidate.key === key)
      if (row !== undefined) row.description = field.value
    }

    return () => {
      let { marks, units } = handle.props
      let amountDue = total()

      return (
        <>
          <table mix={tableStyle}>
            <thead>
              <tr>
                <th>{ITEM_COLUMNS.description}</th>
                <th mix={[numericHeadStyle, narrowColumnStyle]}>{ITEM_COLUMNS.quantity}</th>
                <th mix={narrowColumnStyle}>{ITEM_COLUMNS.unit}</th>
                <th mix={[numericHeadStyle, narrowColumnStyle]}>{ITEM_COLUMNS.unitPrice}</th>
                <th mix={[numericHeadStyle, narrowColumnStyle]}>Celkem</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                let errors = refused[index] ?? {}

                let line = (
                  <tr key={row.key}>
                    <td>
                      <input
                        aria-describedby={
                          errors.description === undefined
                            ? undefined
                            : `${row.key}-description-error`
                        }
                        aria-invalid={errors.description === undefined ? undefined : 'true'}
                        aria-label={`Popis položky ${index + 1}`}
                        data-loud={errors.description === undefined ? undefined : ''}
                        data-row-key={row.key}
                        mix={[
                          inputStyle,
                          quietInputStyle,
                          ref((node) => {
                            if (row.key !== focusKey) return
                            focusKey = null
                            node.focus()
                          }),
                          on('focus', (event) => {
                            focused = event.currentTarget
                          }),
                          on('input', (event) => {
                            row.description = event.currentTarget.value
                            errors.description = undefined
                            handle.update()
                          }),
                        ]}
                        name="item.description"
                        placeholder="Popis položky"
                        value={row.description}
                      />
                    </td>
                    <td>
                      <input
                        aria-invalid={
                          errors.quantity === undefined && readsAsNumber(row.quantity)
                            ? undefined
                            : 'true'
                        }
                        aria-describedby={
                          errors.quantity === undefined ? undefined : `${row.key}-quantity-error`
                        }
                        aria-label={`Množství položky ${index + 1}`}
                        data-loud={errors.quantity === undefined ? undefined : ''}
                        class="num"
                        inputmode="decimal"
                        mix={[
                          inputStyle,
                          quietInputStyle,
                          numericInputStyle,
                          on('input', (event) => {
                            row.quantity = event.currentTarget.value
                            errors.quantity = undefined
                            handle.update()
                          }),
                        ]}
                        name="item.quantity"
                        value={row.quantity}
                      />
                    </td>
                    <td>
                      {/*
                        A select over the code list from Nastavení, the same as the invoice
                        table. Here the reason is sharper: the plan writes its unit onto
                        every invoice it ever produces, so a typo is a typo repeated for a
                        year. It is also what keeps the four parallel arrays paired — a
                        select always submits, empty or not. `unitOptions` carries a unit
                        the list no longer has, so editing an old rule cannot rewrite it.
                      */}
                      <select
                        aria-label={`MJ položky ${index + 1}`}
                        mix={[
                          selectStyle,
                          on('input', (event) => {
                            row.unit = event.currentTarget.value
                          }),
                        ]}
                        name="item.unit"
                      >
                        {/* A value, not a placeholder — a paušál has no unit. */}
                        <option selected={row.unit === ''} value="">
                          {NO_UNIT_LABEL}
                        </option>
                        {unitOptions(units, row.unit).map((unit) => (
                          <option key={unit} selected={unit === row.unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        aria-invalid={
                          errors.unitPrice === undefined && readsAsNumber(row.unitPrice)
                            ? undefined
                            : 'true'
                        }
                        aria-describedby={
                          errors.unitPrice === undefined ? undefined : `${row.key}-unitPrice-error`
                        }
                        aria-label={`Cena za MJ položky ${index + 1}`}
                        data-loud={errors.unitPrice === undefined ? undefined : ''}
                        class="num"
                        inputmode="decimal"
                        mix={[
                          inputStyle,
                          quietInputStyle,
                          numericInputStyle,
                          on('input', (event) => {
                            row.unitPrice = event.currentTarget.value
                            errors.unitPrice = undefined
                            handle.update()
                          }),
                        ]}
                        name="item.unitPrice"
                        value={row.unitPrice}
                      />
                    </td>
                    <td
                      class="num"
                      mix={reads(row) ? lineTotalStyle : [lineTotalStyle, unreadableTotalStyle]}
                    >
                      {reads(row) ? formatAmountWithCurrency(rowTotal(row)) : '—'}
                    </td>
                    <td mix={numericCellStyle}>
                      {rows.length > 1 ? (
                        <button
                          aria-label={`Odebrat řádek položky ${index + 1}`}
                          mix={[
                            destructiveRowActionButton,
                            ref((node, signal) => {
                              removeButtons.set(row.key, node)
                              signal.addEventListener('abort', () => removeButtons.delete(row.key))
                            }),
                            on('click', async (event) => {
                              // Only reachable once hydrated; without script this stays a
                              // submit and the server removes the row.
                              event.preventDefault()
                              await removeRow(index)
                            }),
                          ]}
                          name="intent"
                          type="submit"
                          value={`remove-item:${index}`}
                        >
                          ×
                        </button>
                      ) : null}
                    </td>
                  </tr>
                )

                let sentences = ITEM_ERROR_FIELDS.flatMap((field): [ItemErrorField, string][] => {
                  let message = errors[field]
                  return message === undefined ? [] : [[field, message]]
                })

                return (
                  <>
                    {line}
                    {sentences.length === 0 ? null : (
                      <tr key={`${row.key}-errors`}>
                        <td colspan={6} mix={rowErrorStyle}>
                          {sentences.map(([field, message]) => (
                            <span id={`${row.key}-${field}-error`} key={field}>
                              {`${ITEM_COLUMNS[field]}: ${message}`}
                            </span>
                          ))}
                        </td>
                      </tr>
                    )}
                  </>
                )
              })}
            </tbody>
          </table>

          <div mix={footStyle}>
            <button
              mix={[
                secondaryButton,
                ref((node) => {
                  addButton = node
                }),
                on('click', (event) => {
                  event.preventDefault()
                  let row = emptyRow(`row-${nextKey++}`)
                  rows.push(row)
                  focusKey = row.key
                  handle.update()
                }),
              ]}
              name="intent"
              type="submit"
              value="add-item"
            >
              Přidat řádek
            </button>
            <span mix={noteStyle}>
              Pravidlo bere ceny odsud, ne z poslední faktury — po zdražení stačí přepsat cenu tady.
            </span>
            <span class="num" mix={totalStyle}>
              {formatAmountWithCurrency(amountDue)}
            </span>
          </div>

          <div mix={marksStyle}>
            <span mix={noteStyle} style={{ flex: 'none' }}>
              Vložit do popisu:
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {marks.map((mark) => (
                <button
                  key={mark.name}
                  mix={[
                    ghostButton,
                    markButtonStyle,
                    on('click', (event) => {
                      let field = focused
                      if (field === null) return
                      event.preventDefault()
                      insertMark(field, mark.name)
                    }),
                  ]}
                  name="intent"
                  type="submit"
                  value={`mark:${mark.name}`}
                >
                  {`{${mark.name}}`}
                </button>
              ))}
            </div>
          </div>

          <div mix={legendStyle}>
            {marks.map((mark) => (
              <div key={mark.name} mix={legendRowStyle}>
                <span mix={markStyle}>{`{${mark.name}}`}</span>
                <span>{mark.description}</span>
              </div>
            ))}
          </div>
        </>
      )
    }
  },
)
