import type { Handle, SerializableProps } from 'remix/component'
import { clientEntry, css, on } from 'remix/component'

import { inputStyle } from '../../../ui/public/input-style.ts'
import { watchRedraw } from '../../../ui/public/server-redraw.ts'

/**
 * The issue date, the payment term in days, and the due date — kept in step.
 *
 * Three fields, two of which are derived from the third in either direction:
 * change the term and the due date follows; pick a due date and the term follows.
 * Whichever the user touched last wins.
 *
 * Only the **dates** are submitted. `dueDays` is a convenience for filling the
 * form in; an invoice stores two dates and no term, so nothing downstream has to
 * decide which of the three is authoritative.
 *
 * Without JavaScript all three are plain inputs, and a blank due date makes the
 * server apply the default term from Nastavení.
 */

interface DueDateProps extends SerializableProps {
  /** The id of the field the caret is owed, when a refused act named one of these two. */
  autofocusId?: string
  /**
   * The three values as the server drew them, in one object so that a redraw can be told from
   * a render of the island's own — see `watchRedraw`.
   */
  dates: { dueDate: string; dueDays: string; issueDate: string }
  dueDateError?: string
  /**
   * True when the invoice is already issued: the issue date is locked and the form
   * renders it separately, so this island must not draw a second one. The value is
   * still tracked, because the term is derived from it.
   */
  hideIssueDate?: boolean
  issueDateError?: string
}

/* Matches `Field` in app/ui/field.tsx — these three cannot use it, because they
   need input handlers on the control, but they must look identical beside it. */
const fieldStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5px',
  minWidth: 0,
})

const labelStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const errorStyle = css({
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

/* Kept in the DOM rather than removed: the field still submits the issue date, and
   the hydrated island still derives the payment term from it. */
const hiddenStyle = css({ display: 'none' })

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000

/**
 * Date arithmetic on `yyyy-MM-dd` strings.
 *
 * `Temporal` would be the obvious tool, but this module ships to the browser and
 * pulling a date implementation over the wire for two operations is not worth it.
 * `Date.UTC` keeps it correct anyway: doing the arithmetic in UTC means no
 * daylight-saving transition can shift the result by a day.
 */
function shiftDate(iso: string, days: number): string {
  let parts = iso.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return ''

  let shifted = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]! + days))
  return shifted.toISOString().slice(0, 10)
}

function daysBetween(from: string, to: string): number | null {
  let start = Date.parse(`${from}T00:00:00Z`)
  let end = Date.parse(`${to}T00:00:00Z`)
  if (Number.isNaN(start) || Number.isNaN(end)) return null

  return Math.round((end - start) / MILLISECONDS_PER_DAY)
}

export const DueDateIsland = clientEntry(
  import.meta.url,
  function DueDateIsland(handle: Handle<DueDateProps>) {
    let { dueDate, dueDays, issueDate } = handle.props.dates
    let isRedrawn = watchRedraw(handle.props.dates)

    function syncDueDateFromTerm() {
      let days = Number(dueDays)
      if (issueDate === '' || !Number.isInteger(days) || days < 0) return

      let next = shiftDate(issueDate, days)
      if (next !== '') dueDate = next
    }

    function syncTermFromDueDate() {
      let days = daysBetween(issueDate, dueDate)
      if (days !== null) dueDays = String(days)
    }

    return () => {
      let { autofocusId, dates, dueDateError, hideIssueDate = false, issueDateError } = handle.props
      // A picked customer brings their term, and the round trip draws the dates it gives.
      if (isRedrawn(dates)) ({ dueDate, dueDays, issueDate } = dates)

      return (
        <>
          <label mix={[fieldStyle, hideIssueDate ? hiddenStyle : null]} for="field-issueDate">
            <span mix={labelStyle}>Datum vystavení *</span>
            {/*
              The same two attributes `Field` sets, because they are what makes the error
              visible at all: `inputStyle`'s red frame and ring hang off `[aria-invalid]`, so a
              sentence without it is a message beside an input that still looks fine. Written
              out here rather than reached for, since these three inputs move together and
              cannot go through `Field`.
            */}
            <input
              aria-describedby={issueDateError === undefined ? undefined : 'field-issueDate-error'}
              aria-invalid={issueDateError === undefined ? undefined : 'true'}
              autofocus={autofocusId === 'field-issueDate'}
              class="num"
              id="field-issueDate"
              mix={[
                inputStyle,
                on('input', (event) => {
                  issueDate = event.currentTarget.value
                  // Moving the issue date keeps the agreed term and moves the due
                  // date with it — that is what "splatnost 14 dní" means.
                  syncDueDateFromTerm()
                  handle.update()
                }),
              ]}
              name="issueDate"
              required
              type="date"
              value={issueDate}
            />
            {issueDateError === undefined ? null : (
              <span id="field-issueDate-error" mix={errorStyle}>
                {issueDateError}
              </span>
            )}
          </label>

          <label mix={fieldStyle} for="field-dueDays">
            <span mix={labelStyle}>Splatnost (dní)</span>
            <input
              class="num"
              id="field-dueDays"
              min="0"
              mix={[
                inputStyle,
                on('input', (event) => {
                  dueDays = event.currentTarget.value
                  syncDueDateFromTerm()
                  handle.update()
                }),
              ]}
              name="dueDays"
              step="1"
              type="number"
              value={dueDays}
            />
          </label>

          <label mix={fieldStyle} for="field-dueDate">
            <span mix={labelStyle}>Datum splatnosti</span>
            <input
              aria-describedby={dueDateError === undefined ? undefined : 'field-dueDate-error'}
              aria-invalid={dueDateError === undefined ? undefined : 'true'}
              autofocus={autofocusId === 'field-dueDate'}
              class="num"
              id="field-dueDate"
              mix={[
                inputStyle,
                on('input', (event) => {
                  dueDate = event.currentTarget.value
                  syncTermFromDueDate()
                  handle.update()
                }),
              ]}
              name="dueDate"
              type="date"
              value={dueDate}
            />
            {dueDateError === undefined ? null : (
              <span id="field-dueDate-error" mix={errorStyle}>
                {dueDateError}
              </span>
            )}
          </label>
        </>
      )
    }
  },
)
