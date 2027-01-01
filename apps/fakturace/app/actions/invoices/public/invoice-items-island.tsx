import type { Handle, SerializableProps } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import type { ItemErrorField } from '../../../domain/public/invoice-items.ts'
import { ITEM_COLUMNS, ITEM_ERROR_FIELDS } from '../../../domain/public/invoice-items.ts'
import {
  formatAmountWithCurrency,
  lineTotal,
  parseAmount,
  parseDecimal,
  readRounding,
  readsAsNumber,
} from '../../../domain/public/money.ts'
import { NO_UNIT_LABEL, startingUnit, unitOptions } from '../../../domain/public/units.ts'
import {
  destructiveRowActionButton,
  ghostButton,
  secondaryButton,
} from '../../../ui/public/button.ts'
import { inputStyle, quietInputStyle, rowErrorStyle } from '../../../ui/public/input-style.ts'
import { watchRedraw } from '../../../ui/public/server-redraw.ts'
import { errorId, itemFieldId } from './item-field-id.ts'
import { roundingStep, totalsBlock } from './item-totals.ts'

/**
 * The invoice items table, hydrated.
 *
 * The server renders this same component, so there is no markup to keep in sync
 * and no hydration mismatch. Before hydration the buttons are ordinary submits and
 * the server does the work — one round trip per row, but it works with scripting
 * off. After hydration the click handlers call `preventDefault()` and the rows
 * change locally, with the totals recomputing as you type.
 *
 * ## Why every field here calls `handle.update()`
 *
 * An element rendered with a `value` prop is a *controlled* input to `@remix-run/component`.
 * On every `input` event it queues a microtask that writes the last **rendered**
 * value back over what the person just typed, and only a re-render that reaches
 * that same element cancels it. So an input handler that skips `handle.update()`
 * does not save a render — it erases the keystroke. It happened once: Popis and MJ
 * left the handler out on the grounds that nothing derived depends on the text, and
 * the text was wiped a microtask later. There is no such thing here as a controlled
 * input too cheap to re-render.
 *
 * Re-rendering does not move the caret, but not because the reconciler is clever
 * about it — `patchHostProps` never reads the DOM, it compares the previously
 * rendered prop with the next one and writes when they differ. What saves the caret
 * is that the keystroke is written into the row object *before* `update()` runs, so
 * the value being written is the one the field already holds, and the browser's own
 * value setter is a no-op when the value does not change. Write into the row *after*
 * `update()` and the field starts fighting the person typing.
 *
 * The totals shown here are display only. The server recomputes every number when
 * the form is submitted and its answer is what gets stored.
 */

export type ItemRow = {
  description: string
  /**
   * What a refused save said about this row, per field. Empty while the form has not been
   * submitted — the quiet, live error is worked out here from the value itself.
   *
   * Each one is cleared by the first keystroke in its own field: the sentence answered a
   * submit, and once the value moves it is answering a value nobody sent.
   */
  errors: { description?: string; quantity?: string; unitPrice?: string }
  key: string
  quantity: string
  unit: string
  unitPrice: string
}

interface InvoiceItemsProps extends SerializableProps {
  /**
   * The id of the field that should take the caret when the page arrives, or nothing.
   *
   * Only a refused act sends one — `9c/1`: *„při pokusu o vystavení se vyskočí souhrn a fokus
   * na první chybu"*. An opened koncept sends nothing: it announces, and the reader decides.
   */
  autofocusId?: string
  /**
   * How this customer's invoices round. There is no control for it on the form — it comes
   * from the customer's record and rides along in a hidden field — so it arrives here as
   * the string that field carries and is read back rather than trusted.
   */
  rounding: string
  rows: ItemRow[]
  /** The MJ column's offer, maintained in Nastavení → Měrné jednotky. */
  units: string[]
}

/*
 * The design's line-item grammar, on a real `<table>`: no frame around the row,
 * a hairline between rows, and the fields only showing their box once they are
 * being used (see `quietInputStyle`). The ghost row's rule closes the block, and
 * the totals sit under it on the right — "K úhradě" two sizes up from the rest.
 */
const tableStyle = css({
  borderCollapse: 'collapse',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  width: '100%',

  /* What a cell's own block takes over, though this selector weighs more. */
  '@layer defaults': {
    '& td': { padding: '3px 4px' },
    '& th': { textAlign: 'start' },
  },

  '& th': {
    borderBottom: '1px solid var(--color-divider)',
    color: 'var(--color-ink-soft)',
    fontSize: 'var(--font-size-2xs)',
    fontWeight: 400,
    lineHeight: 'var(--line-height-2xs)',
    padding: '0 4px 7px',
  },

  '& td': {
    borderBottom: '1px solid var(--color-divider)',
    verticalAlign: 'middle',
  },

  '& tr:last-child td': {
    borderBottom: '1px solid var(--color-divider)',
  },

  '& input': {
    width: '100%',
  },
})

/* The quiet field's twin for a select: no box until it is being used, same metrics. */
const quietSelectStyle = css({
  appearance: 'none',
  background: 'transparent',
  border: '1px solid transparent',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-text)',
  font: 'inherit',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  minHeight: '36px',
  padding: '6px 8px',
  width: '100%',

  '&:hover:not(:disabled):not(:focus)': {
    borderColor: 'var(--color-line-control)',
  },

  '&:focus': {
    background: 'var(--color-surface-raised)',
    borderColor: 'var(--color-accent)',
    boxShadow: '0 0 0 3px color-mix(in srgb, var(--color-focus) 18%, transparent)',
    outline: 'none',
  },
})

const numericHeadStyle = css({ textAlign: 'end' })

const narrowColumnStyle = css({ whiteSpace: 'nowrap', width: '112px' })

/* Right-aligning the control itself, so the digits line up with the column head. */
const numericInputStyle = css({ textAlign: 'end' })

const numericCellStyle = css({ textAlign: 'end' })

const lineTotalStyle = css({ fontWeight: 600, textAlign: 'end' })

/* The dash carries the same red as the value that caused it, so the row says it twice —
   both times in text, neither time by moving anything. */
const unreadableTotalStyle = css({ color: 'var(--color-danger-ink)' })

const footStyle = css({
  alignItems: 'flex-start',
  display: 'flex',
  gap: '12px',
  justifyContent: 'space-between',
  marginTop: '14px',
})

const totalsStyle = css({
  columnGap: '26px',
  display: 'grid',
  fontSize: 'var(--font-size-sm)',
  gridTemplateColumns: 'auto auto',
  lineHeight: 'var(--line-height-sm)',
  rowGap: '6px',
  textAlign: 'end',
})

const grandLabelStyle = css({
  alignSelf: 'center',
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-lg)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-lg)',
})

const grandValueStyle = css({
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-lg)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-lg)',
})

/* The soft ink of the column heads, for the same reason: these two name how the figure
   below was arrived at, and the figure is what the eye is looking for. */
const stepLabelStyle = css({ color: 'var(--color-ink-soft)' })

/* `9c/6`: the box the empty states elsewhere use, since it stands where the table would. */
const emptyStyle = css({
  border: '1px dashed var(--color-neutral-300)',
  borderRadius: 'var(--radius-md)',
  padding: '18px',
  textAlign: 'center',
})

const emptyTitleStyle = css({
  fontSize: 'var(--font-size-sm)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-sm)',
  marginBottom: '3px',
})

const emptyBodyStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  margin: '0 0 12px',
})

/* Full width and without the rule: the foot of an empty table, not the totals block (`9c/6`). */
const emptyFootStyle = css({
  alignItems: 'baseline',
  display: 'flex',
  fontSize: 'var(--font-size-sm)',
  justifyContent: 'space-between',
  lineHeight: 'var(--line-height-sm)',
  marginTop: '14px',
})

const emptyFootValueStyle = css({ fontWeight: 600 })

/** This row's sentences in column order, so a row with two of them reads left to right. */
function rowErrors(row: ItemRow): [ItemErrorField, string][] {
  return ITEM_ERROR_FIELDS.flatMap((field): [ItemErrorField, string][] => {
    let message = row.errors[field]
    return message === undefined ? [] : [[field, message]]
  })
}

function emptyRow(key: string, units: readonly string[]): ItemRow {
  return {
    description: '',
    errors: {},
    key,
    quantity: '1',
    unit: startingUnit(units),
    unitPrice: '',
  }
}

export const InvoiceItemsIsland = clientEntry(
  import.meta.url,
  function InvoiceItemsIsland(handle: Handle<InvoiceItemsProps>) {
    let rows = handle.props.rows.map((row) => ({ ...row, errors: { ...row.errors } }))
    let isRedrawn = watchRedraw(handle.props.rows)
    let nextKey = rows.length
    let rounding = readRounding(handle.props.rounding)

    /**
     * The number the ghost row's line will take once somebody types into it.
     *
     * The ghost is keyed `ghost-n` and the line it turns into `row-n`, never the same key, so
     * the line is always a fresh node and the ghost under it a fresh, empty one. What ties the
     * two together is the number: a keystroke that reaches the old ghost before the re-render
     * has replaced it finds `row-n` and is written there instead of starting a second line.
     */
    let ghostNumber = nextKey

    /*
     * The row whose Popis should take the caret, set by *+ Položka* and cleared by the
     * field that takes it. A key rather than a node, because the node does not exist yet
     * when the button is clicked — and a key survives the row moving.
     */
    let focusKey: string | null = null

    /* The controls a removal has to hand the caret on to, collected as they mount. */
    let removeButtons = new Map<string, HTMLButtonElement>()
    let addButton: HTMLButtonElement | null = null

    function rowTotal(row: ItemRow): number {
      return lineTotal(parseDecimal(row.quantity), parseAmount(row.unitPrice))
    }

    function reads(row: ItemRow): boolean {
      return readsAsNumber(row.quantity) && readsAsNumber(row.unitPrice)
    }

    /**
     * The sum, which stops moving while any row cannot be read.
     *
     * Held rather than recomputed, because the design draws the line between the two:
     * *"nula je tvrzení, pomlčka je přiznání"*. Dropping the unreadable line and printing
     * the rest as the amount due is the same assertion in a bigger typeface — a number
     * that looks settled and is not. So the figure stays at the last one that was true of
     * the whole table, and the row underneath is where the dash says why.
     *
     * The initial value is whatever the props render to, unreadable rows and all: after a
     * refused submit the server hands back what was typed, and there is no earlier state
     * to hold on to.
     */
    let heldTotal = rows.reduce((sum, row) => sum + rowTotal(row), 0)

    function total(): number {
      if (rows.every(reads)) heldTotal = rows.reduce((sum, row) => sum + rowTotal(row), 0)
      return heldTotal
    }

    /**
     * Removes a row and puts the caret where the next removal would be.
     *
     * On the × of the row that took this one's place, or the last row's when the one
     * removed was the last — the same control, so a run of rows goes with repeated
     * Enter presses rather than a lap of tabbing each time. The renumbered
     * `aria-label` says which row that now is, which is also the announcement that
     * the list moved under you.
     *
     * With no row left the table gives way to the empty state, and *+ První položka* is the
     * only thing left to do there. Without any of this the clicked button takes the focus
     * with it when it goes and `<body>` gets it — which for anyone on a keyboard means
     * starting again from the top of the page.
     */
    async function removeRow(index: number): Promise<void> {
      rows.splice(index, 1)

      let next = rows[Math.min(index, rows.length - 1)]
      // The buttons only exist after the re-render this awaits.
      await handle.update()

      let target = next === undefined ? addButton : removeButtons.get(next.key)
      target?.focus()
    }

    /**
     * Adding a line is only ever the start of writing one, so the caret goes where the
     * writing does. Without this it stays on the button and the next keystroke goes
     * nowhere — the row is added and then waits.
     */
    function addRow(): void {
      let row = emptyRow(`row-${nextKey++}`, handle.props.units)
      rows.push(row)
      focusKey = row.key
      ghostNumber = nextKey
      handle.update()
    }

    /**
     * Turns what was typed into the ghost row into a line of its own (`5a`).
     *
     * Not while a composition is open: a dead key — *ˇ* before *c* — holds its character in the
     * field until it is resolved, and moving the caret to another node mid-composition drops
     * it. `compositionend` calls this again once the character exists.
     */
    function typeIntoGhost(number: number, event: Event & { currentTarget: HTMLInputElement }) {
      if ('isComposing' in event && event.isComposing) return

      let description = event.currentTarget.value
      let key = `row-${number}`
      let row = rows.find((candidate) => candidate.key === key)

      if (row === undefined) {
        if (description.trim() === '') return
        row = emptyRow(key, handle.props.units)
        rows.push(row)
        nextKey = Math.max(nextKey, number + 1)
        ghostNumber = nextKey
        focusKey = key
      }

      row.description = description
      handle.update()
    }

    return () => {
      /* A round trip redraws the table: a refused save brings its sentences, a picked customer
         their rounding. What was typed is in those rows already, because the form sent it. */
      if (isRedrawn(handle.props.rows)) {
        rows = handle.props.rows.map((row) => ({ ...row, errors: { ...row.errors } }))
        nextKey = rows.length
        ghostNumber = nextKey
        focusKey = null
        rounding = readRounding(handle.props.rounding)
        heldTotal = rows.reduce((sum, row) => sum + rowTotal(row), 0)
      }

      let { autofocusId } = handle.props
      let sums = totalsBlock(total(), rounding)

      if (rows.length === 0) {
        /*
         * `9c/6`: the table gives way to words of its own, and the block under it to one row.
         * *K úhradě* is a claim about a document that cannot be issued without a line, and
         * there is nothing to round — so *Součet položek* stands alone, rounding customer or
         * not, and the totals block begins with the first item.
         */
        return (
          <>
            <div mix={emptyStyle}>
              <div mix={emptyTitleStyle}>Zatím žádná položka</div>
              <p mix={emptyBodyStyle}>Bez položky nejde fakturu vystavit.</p>
              <button
                mix={[
                  secondaryButton,
                  ref((node) => {
                    addButton = node
                  }),
                  on('click', (event) => {
                    event.preventDefault()
                    addRow()
                  }),
                ]}
                name="intent"
                type="submit"
                value="add-item"
              >
                + První položka
              </button>
            </div>
            <div mix={emptyFootStyle}>
              <span mix={stepLabelStyle}>Součet položek</span>
              <span class="num" mix={emptyFootValueStyle}>
                {formatAmountWithCurrency(0)}
              </span>
            </div>
          </>
        )
      }

      let ghost = ghostNumber

      return (
        <>
          <table mix={tableStyle}>
            <thead>
              <tr>
                <th>{ITEM_COLUMNS.description} *</th>
                <th mix={[numericHeadStyle, narrowColumnStyle]}>{ITEM_COLUMNS.quantity}</th>
                <th mix={narrowColumnStyle}>{ITEM_COLUMNS.unit}</th>
                <th mix={[numericHeadStyle, narrowColumnStyle]}>{ITEM_COLUMNS.unitPrice}</th>
                <th mix={[numericHeadStyle, narrowColumnStyle]}>Celkem</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <>
                  <tr key={row.key}>
                    <td>
                      <input
                        aria-label={`Popis položky ${index + 1}`}
                        mix={[
                          inputStyle,
                          quietInputStyle,
                          /*
                           * Always attached, deciding for itself — a mixin list that changes
                           * shape between renders is a different list to the reconciler, and
                           * `ref` only runs on the element it was inserted with anyway, so
                           * the rows that were already here never see it fire.
                           */
                          ref((node) => {
                            if (row.key !== focusKey) return
                            focusKey = null
                            node.focus()
                            // At the end of what is there — a line the ghost row started
                            // arrives with its first letters, and typing goes on after them.
                            node.setSelectionRange(node.value.length, node.value.length)
                          }),
                          on('input', (event) => {
                            row.description = event.currentTarget.value
                            row.errors.description = undefined
                            handle.update()
                          }),
                        ]}
                        aria-describedby={
                          row.errors.description === undefined
                            ? undefined
                            : errorId(row.key, 'description')
                        }
                        aria-invalid={row.errors.description === undefined ? undefined : 'true'}
                        autofocus={itemFieldId(row.key, 'description') === autofocusId}
                        data-loud={row.errors.description === undefined ? undefined : ''}
                        id={itemFieldId(row.key, 'description')}
                        name="item.description"
                        /* Always, not only when empty: the column has a heading but a row does
                         not, and a borderless empty cell says nothing about what belongs in
                         it. A statement rather than an instruction — five rows of *Vyplňte…*
                         would be five orders for work nobody has failed to do yet. */
                        placeholder="Popis položky"
                        value={row.description}
                      />
                    </td>
                    <td>
                      <input
                        aria-describedby={
                          row.errors.quantity === undefined
                            ? undefined
                            : errorId(row.key, 'quantity')
                        }
                        aria-invalid={readsAsNumber(row.quantity) ? undefined : 'true'}
                        aria-label={`Množství položky ${index + 1}`}
                        autofocus={itemFieldId(row.key, 'quantity') === autofocusId}
                        data-loud={row.errors.quantity === undefined ? undefined : ''}
                        class="num"
                        id={itemFieldId(row.key, 'quantity')}
                        inputmode="decimal"
                        mix={[
                          inputStyle,
                          quietInputStyle,
                          numericInputStyle,
                          on('input', (event) => {
                            row.quantity = event.currentTarget.value
                            row.errors.quantity = undefined
                            handle.update()
                          }),
                        ]}
                        name="item.quantity"
                        value={row.quantity}
                      />
                    </td>
                    <td>
                      {/*
                      A select over the code list, not free text. A unit typed by hand is a
                      word that ends up spelled four ways across a year of documents — "ks",
                      "Ks", "kus", "kusů" — each of them fine on the invoice it is on. The
                      list lives in Nastavení → Měrné jednotky, so a new unit is added once
                      rather than retyped. `unitOptions` keeps whatever this row already
                      says, list or no list: a select submits only what it renders, so a
                      line written when "výtisk" was still offered must not be quietly
                      turned into "ks" by opening the invoice.
                    */}
                      <select
                        aria-label={`MJ položky ${index + 1}`}
                        mix={[
                          quietSelectStyle,
                          on('input', (event) => {
                            row.unit = event.currentTarget.value
                            handle.update()
                          }),
                        ]}
                        name="item.unit"
                      >
                        {/* A value, not a placeholder — a paušál has no unit. */}
                        <option selected={row.unit === ''} value="">
                          {NO_UNIT_LABEL}
                        </option>
                        {unitOptions(handle.props.units, row.unit).map((unit) => (
                          <option key={unit} selected={unit === row.unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {/*
                      `inputmode`, not `type="number"`: the field has to take "1 234,50"
                      the way a Czech keyboard produces it, and a number input rejects
                      the comma and adds spinners the design does not have. What it does
                      not do is stop letters, so an unreadable amount says so instead of
                      quietly counting as nothing — see `readsAsNumber`.
                    */}
                      <input
                        aria-describedby={
                          row.errors.unitPrice === undefined
                            ? undefined
                            : errorId(row.key, 'unitPrice')
                        }
                        aria-invalid={readsAsNumber(row.unitPrice) ? undefined : 'true'}
                        aria-label={`Cena za MJ položky ${index + 1}`}
                        autofocus={itemFieldId(row.key, 'unitPrice') === autofocusId}
                        data-loud={row.errors.unitPrice === undefined ? undefined : ''}
                        class="num"
                        id={itemFieldId(row.key, 'unitPrice')}
                        inputmode="decimal"
                        mix={[
                          inputStyle,
                          quietInputStyle,
                          numericInputStyle,
                          on('input', (event) => {
                            row.unitPrice = event.currentTarget.value
                            row.errors.unitPrice = undefined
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
                      <button
                        aria-label={`Odebrat položku ${index + 1}`}
                        mix={[
                          destructiveRowActionButton,
                          ref((node, signal) => {
                            removeButtons.set(row.key, node)
                            signal.addEventListener('abort', () => removeButtons.delete(row.key))
                          }),
                          on('click', async (event) => {
                            // Only reachable once hydrated; without JavaScript
                            // this stays a submit and the server removes the row.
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
                    </td>
                  </tr>
                  {/*
                  The sentence on the row's own line, not in the cell under its field:
                  *„Vyplňte popis položky."* in the `Popis` column wraps to three lines and
                  grows the row by more than it weighs, and two errors in one row would each
                  wrap to a different width. Design, 19 Aug 2026 — the field keeps the frame
                  and the ring, the sentence takes the width.
                */}
                  {rowErrors(row).length === 0 ? null : (
                    <tr key={`${row.key}-errors`}>
                      <td colspan={6} mix={rowErrorStyle}>
                        {/* The column, because the sentence does not sit under its field —
                            and only the column, because the row is the one right above it. */}
                        {rowErrors(row).map(([field, message]) => (
                          <span id={errorId(row.key, field)} key={field}>
                            {`${ITEM_COLUMNS[field]}: ${message}`}
                          </span>
                        ))}
                      </td>
                    </tr>
                  )}
                </>
              ))}
              {/*
                `5a`'s ghost row: typing into it is adding a line, next to *+ Položka* rather
                than instead of it. It carries no `value`, because a controlled field would
                have the runtime write "" back over the first letter before the line exists to
                take it — and its own name, `item.new`, because a Popis with no quantity beside
                it would shift the four parallel item arrays (`readInvoiceForm`). Text typed
                before hydration arrives under that name and becomes the line on the server.
              */}
              <tr key={`ghost-${ghost}`}>
                <td>
                  <input
                    aria-label="Přidat položku"
                    mix={[
                      inputStyle,
                      quietInputStyle,
                      on('input', (event) => typeIntoGhost(ghost, event)),
                      on('compositionend', (event) => typeIntoGhost(ghost, event)),
                    ]}
                    name="item.new"
                    placeholder="Přidat položku…"
                  />
                </td>
                <td />
                <td />
                <td />
                <td />
                <td />
              </tr>
            </tbody>
          </table>

          <div mix={footStyle}>
            <button
              mix={[
                ghostButton,
                ref((node) => {
                  addButton = node
                }),
                on('click', (event) => {
                  event.preventDefault()
                  addRow()
                }),
              ]}
              name="intent"
              type="submit"
              value="add-item"
            >
              + Položka
            </button>
            {/*
              The block takes its shape from the customer's setting, not from the figure
              this invoice happens to come to. Somebody who rounds gets all three rows even
              when the step is 0,00: the row is the only place the form admits the setting
              exists, there being no control for it, and meeting it first on the invoice
              that did not come out even is meeting it as an apparent discrepancy.
              Somebody who does not round gets "K úhradě" alone, because "Součet položek"
              above it would be the same figure twice, which reads as a mistake rather than
              as a sum. Held by the setting, the block keeps its height while the figures
              move under the caret.

              The sheet's rule is the other one — it leaves a zero step out (`27 Doklad`,
              case 5). A finished document is read once, and a nought on it is money that
              is not there.
            */}
            <div mix={totalsStyle}>
              {rounding === 'none' ? null : (
                <>
                  <span mix={stepLabelStyle}>Součet položek</span>
                  <span class="num">{formatAmountWithCurrency(sums.items)}</span>
                  <span mix={stepLabelStyle}>Zaokrouhlení</span>
                  <span class="num">{roundingStep(sums.step)}</span>
                </>
              )}
              <span mix={grandLabelStyle}>K úhradě</span>
              <span class="num" mix={grandValueStyle}>
                {formatAmountWithCurrency(sums.due)}
              </span>
            </div>
          </div>
        </>
      )
    }
  },
)
