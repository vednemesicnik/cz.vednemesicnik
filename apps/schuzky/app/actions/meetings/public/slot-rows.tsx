import type { Handle } from 'remix/component'
import { clientEntry, css, on } from 'remix/component'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { IconX } from '@vednemesicnik/ui/public/icon-x/component.tsx'

export type SlotRow = { day: string; time: string }

/** A row's error and the field it stands under: the day, or the time when only that is missing. */
export type SlotRowError = { field: 'day' | 'time'; message: string }

export type SlotRowsProps = {
  /**
   * The rows are only new dates beside those the meeting proposes (`14f`): there may be none, and
   * each is named as a new one.
   */
  areOnlyNew?: boolean
  /** The first day the date picker offers, today in Prague (`2026-12-09`). */
  minDay: string
  /** A row's error, by its place in `rows`. */
  rowErrors: Record<number, SlotRowError>
  /** The rows the form is drawn with; one empty row when there are none, unless `areOnlyNew`. */
  rows: SlotRow[]
  /**
   * The dates the meeting has, as rows. With them the table carries `data-dates-changed` while
   * its rows hold others, for the form's CSS to say what saving sends. A
   * `note`, as that the date has begun (`14p`), stands beside its row until the row is given
   * another start.
   */
  storedRows?: (SlotRow & { note?: string })[]
}

/* Den and Začátek side by side and the cross at the end, every row on the same tracks (`12a`).
   Under 768 px the same two fields and the cross, the columns as wide as the phone leaves them
   (`12c`). */
const tableStyle = css({
  alignItems: 'start',
  columnGap: '8px',
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 11rem) minmax(0, 8rem) auto',
  /* The cross stands right after its row's time, not at the far edge. */
  justifyContent: 'start',
  rowGap: '8px',
  '&[hidden]': { display: 'none' },
  '@media (max-width: 767px)': {
    gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 7rem) auto',
  },
})

/* A row's three cells stand on the table's tracks. */
const rowStyle = css({ display: 'contents' })

const headStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 'var(--font-weight-medium)',
})

/* With a note it takes a column of its own, under its row on a phone; every
   row starts on the first track, whether it has a note or not. */
const notedTableStyle = css({
  gridTemplateColumns: 'minmax(0, 11rem) minmax(0, 8rem) auto auto',
  '& > div > :first-child': { gridColumnStart: 1 },
  '@media (max-width: 767px)': {
    gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 7rem) auto',
  },
})

/* Level with the input's text; hidden in place once the row holds another start, so no row
   moves. */
const rowNoteStyle = css({
  alignSelf: 'center',
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  '&[data-off]': { visibility: 'hidden' },
  '@media (max-width: 767px)': { gridColumn: '1 / -1' },
})

/* The cross stands level with the inputs, whose box is 44 px tall. */
const removeStyle = css({ marginTop: '4px' })

const addStyle = css({ alignSelf: 'flex-start', marginTop: '8px' })

type Row = SlotRow & { error?: SlotRowError; key: number; note?: string }

/**
 * The day a week after `day`, or `''` for a day that is not one. Counted on UTC midnights, which
 * no clock change moves, and without `Temporal`, which the browsers of `.browserslistrc` lack.
 */
function weekLater(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return ''
  let date = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return ''
  date.setUTCDate(date.getUTCDate() + 7)
  return date.toISOString().slice(0, 10)
}

/** Whether the rows that hold anything are not the dates of `stored`, whatever their order. */
function areOthers(rows: readonly SlotRow[], stored: readonly SlotRow[]): boolean {
  let starts = (each: readonly SlotRow[]) =>
    each
      .filter((row) => row.day !== '' || row.time !== '')
      .map((row) => `${row.day}T${row.time}`)
      .sort()
      .join()
  return starts(rows) !== starts(stored)
}

/**
 * The proposed dates (`12a`, `12c`): a native date and time per row, a cross that removes a row
 * and _Přidat termín_, whose new row takes the time of the one before and the day a week later,
 * the most common proposal. Each row's error stands under the field it is about. Before the
 * runtime the rows the page was drawn with are an ordinary form.
 */
export const SlotRows = clientEntry(
  import.meta.url,
  function SlotRows(handle: Handle<SlotRowsProps>) {
    let { areOnlyNew = false } = handle.props
    let initial =
      handle.props.rows.length === 0 && !areOnlyNew ? [{ day: '', time: '' }] : handle.props.rows
    /* An error belongs to its row and moves with it when a row above is removed. */
    let rows: Row[] = initial.map((row, index) => ({
      ...row,
      error: handle.props.rowErrors[index],
      key: index,
    }))
    for (let row of rows) row.note = noteOf(row)
    let nextKey = rows.length
    let addId = `slot-add-${handle.id}`

    /** What the meeting's date the row holds says beside it. */
    function noteOf(row: SlotRow): string | undefined {
      return handle.props.storedRows?.find(
        (stored) => stored.day === row.day && stored.time === row.time,
      )?.note
    }

    function add(): void {
      let last = rows.at(-1)
      rows = [
        ...rows,
        {
          day: last === undefined ? '' : weekLater(last.day),
          key: nextKey++,
          time: last?.time ?? '',
        },
      ]
      handle.update()
      let key = rows.at(-1)?.key
      handle.queueTask(() => document.getElementById(`slot-day-${key}`)?.focus())
    }

    function remove(key: number): void {
      let index = rows.findIndex((row) => row.key === key)
      rows = rows.filter((row) => row.key !== key)
      handle.update()
      let focus = rows[Math.min(index, rows.length - 1)]?.key
      handle.queueTask(() =>
        document.getElementById(focus === undefined ? addId : `slot-day-${focus}`)?.focus(),
      )
    }

    function edit(key: number, part: 'day' | 'time', value: string): void {
      rows = rows.map((row) => (row.key === key ? { ...row, [part]: value } : row))
      if (handle.props.storedRows !== undefined) handle.update()
    }

    return () => {
      let { minDay, storedRows } = handle.props
      let nameOf = (index: number) =>
        areOnlyNew ? `nového termínu ${index + 1}` : `${index + 1}. termínu`

      return (
        <>
          <div
            data-dates-changed={
              storedRows !== undefined && areOthers(rows, storedRows) ? '' : undefined
            }
            hidden={rows.length === 0}
            mix={
              rows.some((row) => row.note !== undefined)
                ? [tableStyle, notedTableStyle]
                : tableStyle
            }
          >
            <span aria-hidden="true" mix={headStyle}>
              Den
            </span>
            <span aria-hidden="true" mix={headStyle}>
              Začátek
            </span>
            <span />
            {rows.map((row, index) => (
              <div key={row.key} mix={rowStyle}>
                <Field
                  error={row.error?.field === 'day' ? row.error.message : undefined}
                  id={`slot-day-${row.key}`}
                >
                  <FieldInput
                    aria-label={`Den ${nameOf(index)}`}
                    defaultValue={row.day}
                    min={minDay}
                    mix={on('change', (event) => edit(row.key, 'day', event.currentTarget.value))}
                    name="slot_day"
                    type="date"
                  />
                </Field>
                <Field
                  error={row.error?.field === 'time' ? row.error.message : undefined}
                  id={`slot-time-${row.key}`}
                >
                  <FieldInput
                    aria-label={`Začátek ${nameOf(index)}`}
                    defaultValue={row.time}
                    mix={on('change', (event) => edit(row.key, 'time', event.currentTarget.value))}
                    name="slot_time"
                    step={300}
                    type="time"
                  />
                </Field>
                <Button
                  aria-label={
                    areOnlyNew ? `Odebrat nový termín ${index + 1}` : `Odebrat ${index + 1}. termín`
                  }
                  disabled={rows.length === 1 && !areOnlyNew}
                  mix={[removeStyle, on('click', () => remove(row.key))]}
                  size="sm"
                  tone="neutral"
                  variant="ghost"
                >
                  <IconX />
                </Button>
                {row.note === undefined ? null : (
                  <span data-off={noteOf(row) === undefined ? '' : undefined} mix={rowNoteStyle}>
                    {row.note}
                  </span>
                )}
              </div>
            ))}
          </div>
          <Button
            id={addId}
            mix={[addStyle, on('click', add)]}
            size="sm"
            tone="neutral"
            variant="outline"
          >
            Přidat termín
          </Button>
        </>
      )
    }
  },
)
