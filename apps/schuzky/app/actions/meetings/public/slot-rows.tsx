import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { IconX } from '@vednemesicnik/ui/public/icon-x/component.tsx'
import { TallyWho } from '@vednemesicnik/ui/public/tally-who/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  begunMessage,
  busyText,
  FAILED_MESSAGE,
  ROW_NOTES,
} from '../../../domain/public/estimate-words.ts'
import type { InvitedPerson } from '../../../domain/public/invitees.ts'
import { hasStartCome } from '../../../domain/public/prague-clock.ts'
import { createDateEstimates, type DateEstimates } from './date-estimates.ts'
import { DateEstimateCell, type RowEstimate } from './date-estimate-cell.tsx'
import { estimateMessage } from './estimate-message.ts'
import { INVITED_EVENT, type InvitedPeople, invitedIn } from './invited-people.ts'
import { RowNote, type RowNoteKind } from './row-note.tsx'

export type SlotRow = { day: string; time: string }

/** A row's error and the field it stands under: the day, or the time when only that is missing. */
export type SlotRowError = { field: 'day' | 'time'; message: string }

export type SlotRowsProps = {
  /**
   * The rows are only new dates beside those the meeting proposes (`14f`): each is named as a new
   * one, and an empty row means there is none.
   */
  areOnlyNew?: boolean
  /** Where the rows ask who is free at their dates, and about whom. */
  availability: {
    href: string
    organiser: string
    /** Everybody the meeting invites; without them the form's invitee picker says who it is. */
    people?: InvitedPerson[]
  }
  /** The first day the date picker offers, today in Prague (`2026-12-09`). */
  minDay: string
  /** When the page was drawn, in milliseconds: which dates have begun, by the app's own clock. */
  now: number
  /** A row's error, by its place in `rows`. */
  rowErrors: Record<number, SlotRowError>
  /** The rows the form is drawn with; one empty row when there are none. */
  rows: SlotRow[]
  /**
   * The dates the meeting has, as rows. With them the table carries `data-dates-changed` while
   * its rows hold others, for the form's CSS to say what saving sends.
   */
  storedRows?: SlotRow[]
}

/* Den and Začátek side by side, the estimate in what they leave and the cross at the end, every row
   on the same tracks (`12a`). Where the form is narrower than the longest estimate takes, on a phone
   or beside the panel on a tablet, it stands under the fields (`12c`). Not the package's
   `RepeatedFields`, whose item has its name and its button on a line over the field: here the dates
   and their estimates are compared down the columns. */
const frameStyle = css({ containerType: 'inline-size' })

const tableStyle = css({
  display: 'grid',
  gap: '8px',
  gridTemplateColumns: '11rem 8rem minmax(0, 1fr) 44px',
  '@container (max-width: 634px)': {
    gridTemplateColumns: 'minmax(0, 1fr) 7rem 44px',
    rowGap: 0,
  },
})

/* On the table's tracks; the names behind a count take a line of their own under the row. */
const rowStyle = css({
  alignItems: 'start',
  display: 'grid',
  gridColumn: '1 / -1',
  gridTemplateColumns: 'subgrid',
  rowGap: '8px',
  /* A row of several lines is told from the next one by a hairline. */
  '@container (max-width: 634px)': {
    borderBottom: '1px solid var(--border)',
    paddingBlock: '14px',
    '&:first-of-type': { paddingTop: '8px' },
  },
})

const headStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 'var(--font-weight-medium)',
})

/* Only where its column is. */
const estimateHeadStyle = css({
  '@container (max-width: 634px)': { display: 'none' },
  '@media (scripting: none)': { display: 'none' },
})

const whoStyle = css({ gridColumn: '1 / -1' })

/* Last in the row whatever stands in it, level with the inputs, whose box is 44 px tall. */
const removeStyle = css({
  gridColumn: '-2 / -1',
  gridRow: 1,
  justifySelf: 'center',
  marginTop: '4px',
})

const addStyle = css({ alignSelf: 'flex-start', marginTop: '8px' })

type Row = SlotRow & {
  /** How many times it has begun to wait for an estimate. */
  asked: number
  error?: SlotRowError
  /** Whether it shows who is busy. */
  isOpen: boolean
  key: number
}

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
 * the most common proposal. Each row's error stands under the field it is about.
 *
 * Beside each date stands how many of the invitees are free by their calendars (`12d`, `12e`),
 * asked again whenever the dates, the length or the invitees change. Numbers go the moment they no
 * longer belong to what the form holds, and their place keeps its size.
 *
 * Before the runtime the rows the page was drawn with are an ordinary form.
 */
export const SlotRows = clientEntry(
  import.meta.url,
  function SlotRows(handle: Handle<SlotRowsProps>) {
    let { areOnlyNew = false, availability, now: drawnAt } = handle.props
    let initial = handle.props.rows.length === 0 ? [{ day: '', time: '' }] : handle.props.rows
    /* An error belongs to its row and moves with it when a row above is removed. */
    let rows: Row[] = initial.map((row, index) => ({
      ...row,
      asked: 0,
      error: handle.props.rowErrors[index],
      isOpen: false,
      key: index,
    }))
    let nextKey = rows.length

    /* What the browser's clock showed when the page's own time was `drawnAt`. */
    let startedAt = Date.now()
    let form: HTMLFormElement | null = null
    let estimates: DateEstimates | null = null
    let about = ''
    let message = ''
    let messageTimer: ReturnType<typeof setTimeout> | undefined
    /* The estimates a page comes with are not announced: only those that follow a change. */
    let isChanged = false

    function nameOf(index: number): string {
      return areOnlyNew ? `nový termín ${index + 1}` : `${index + 1}. termín`
    }

    /** The same at the start of a sentence. */
    function messageNameOf(index: number): string {
      return areOnlyNew ? `Nový termín ${index + 1}` : nameOf(index)
    }

    function invited(): InvitedPeople {
      if (availability.people !== undefined) return { people: availability.people, status: 'known' }
      return (form === null ? undefined : invitedIn(form)) ?? { people: [], status: 'loading' }
    }

    function isWhole(row: SlotRow): boolean {
      return row.day !== '' && row.time !== ''
    }

    function hasBegun(row: SlotRow): boolean {
      return isWhole(row) && hasStartCome(row, drawnAt + Date.now() - startedAt)
    }

    function estimateOf(row: Row): RowEstimate {
      if (!isWhole(row)) return { status: 'empty' }
      if (hasBegun(row)) return { status: 'begun' }
      if (estimates === null) return { status: 'empty' }
      let { status } = invited()
      if (status === 'unlisted') return { status: 'failed' }
      return status === 'loading' ? { status: 'waiting' } : estimates.of(row)
    }

    function noteKind(shown: readonly RowEstimate[]): RowNoteKind {
      if (estimates !== null && invited().status === 'unlisted') return 'unlisted'
      if (shown.some((estimate) => estimate.status === 'failed')) return 'failed'
      return shown.some((estimate) => estimate.status === 'known' && estimate.isSilent)
        ? 'silent'
        : 'explained'
    }

    /** The length and the people, as the endpoints read them from the body. */
    function aboutNow(): string {
      let { people, status } = invited()
      if (form === null || status !== 'known') return status
      let held = new FormData(form)
      let body = new URLSearchParams()
      for (let name of ['_csrf', 'duration', 'duration_other']) {
        let value = held.get(name)
        if (typeof value === 'string') body.append(name, value)
      }
      if (availability.people === undefined) {
        for (let person of people) body.append('invitee', person.email)
      }
      return body.toString()
    }

    /** Asks about what the form holds now, where anything in it is not known yet. */
    function ask(): void {
      let nextAbout = aboutNow()
      if (nextAbout !== about) {
        /* Waiting for a group's members goes on as waiting for the answer. */
        let begins = about === 'loading' ? 0 : 1
        about = nextAbout
        rows = rows.map((row) => ({ ...row, asked: row.asked + begins, isOpen: false }))
      }
      estimates?.ask(
        invited().status === 'known' ? about : '',
        rows.filter((row) => isWhole(row) && !hasBegun(row)),
      )
    }

    function start(node: HTMLElement, signal: AbortSignal): void {
      form = node.closest('form')
      if (form === null) return
      estimates = createDateEstimates({
        href: availability.href,
        onAnswer(changed) {
          let said = changed.flatMap((date) => {
            let index = rows.findIndex((row) => row.day === date.day && row.time === date.time)
            let estimate = estimates?.of(date)
            if (index === -1 || estimate === undefined) return []
            return [{ estimate, name: messageNameOf(index) }]
          })
          if (isChanged && said.length > 0) announce(estimateMessage(said))
          else handle.update()
        },
        signal,
      })
      let onChange = () => {
        if (aboutNow() === about) return
        /* The picker's first word of whom it invites comes with the page. */
        isChanged ||= about !== 'loading'
        ask()
        let hasDates = rows.some((row) => isWhole(row) && !hasBegun(row))
        let isUnlisted = isChanged && hasDates && invited().status === 'unlisted'
        announce(isUnlisted ? ROW_NOTES.unlisted : '')
      }
      signal.addEventListener('abort', () => clearTimeout(messageTimer))
      form.addEventListener('input', onChange, { signal })
      form.addEventListener(INVITED_EVENT, onChange, { signal })
      ask()
      handle.update()
    }

    /** After a change of the rows themselves, with the row that holds another date now. */
    function changed(key?: number): void {
      isChanged = true
      ask()
      let index = rows.findIndex((row) => row.key === key)
      let row = rows[index]
      announce(row === undefined ? '' : knownMessage(row, messageNameOf(index)))
    }

    /**
     * Draws the rows anew and says `text`. The region stays empty for a moment first, long enough for
     * a screen reader to take the same words for news again.
     */
    function announce(text: string): void {
      clearTimeout(messageTimer)
      message = ''
      handle.update()
      if (text === '') return
      messageTimer = setTimeout(() => {
        message = text
        handle.update()
      }, 100)
    }

    /** What is known of a date without asking. */
    function knownMessage(row: Row, name: string): string {
      let estimate = estimateOf(row)
      if (estimate.status === 'begun') return begunMessage(name)
      if (estimate.status === 'failed') {
        return invited().status === 'unlisted' ? ROW_NOTES.unlisted : FAILED_MESSAGE
      }
      return estimate.status === 'known' ? estimateMessage([{ estimate, name }]) : ''
    }

    function add(): void {
      let last = rows.at(-1)
      rows = [
        ...rows,
        {
          asked: 0,
          day: last === undefined ? '' : weekLater(last.day),
          isOpen: false,
          key: nextKey++,
          time: last?.time ?? '',
        },
      ]
      let key = rows.at(-1)?.key
      changed(key)
      handle.queueTask(() => document.getElementById(`slot-day-${key}`)?.focus())
    }

    function remove(key: number): void {
      let index = rows.findIndex((row) => row.key === key)
      rows = rows.filter((row) => row.key !== key)
      /* The last of the new dates leaves an empty row, the way none of them is proposed. */
      if (rows.length === 0) rows = [{ asked: 0, day: '', isOpen: false, key: nextKey++, time: '' }]
      changed()
      let focus = rows[Math.min(index, rows.length - 1)]?.key
      handle.queueTask(() => document.getElementById(`slot-day-${focus}`)?.focus())
    }

    function edit(key: number, part: 'day' | 'time', value: string): void {
      rows = rows.map((row) =>
        row.key === key ? { ...row, [part]: value, asked: row.asked + 1, isOpen: false } : row,
      )
      changed(key)
    }

    function toggle(key: number): void {
      rows = rows.map((row) => (row.key === key ? { ...row, isOpen: !row.isOpen } : row))
      handle.update()
    }

    /** _Obsazeno: Marie Horáková (vy), Jakub Novák_ */
    function whoText(busy: readonly string[]): string {
      let names = new Map(invited().people.map((person) => [person.email, person.name]))
      return busyText(
        busy.map((email) => {
          let name = names.get(email) ?? email
          return email === availability.organiser ? `${name} (vy)` : name
        }),
      )
    }

    return () => {
      let { minDay, storedRows } = handle.props
      let nameOfDate = (index: number) =>
        areOnlyNew ? `nového termínu ${index + 1}` : `${index + 1}. termínu`
      let shown = rows.map(estimateOf)

      return (
        <>
          <div mix={frameStyle}>
            <div
              data-dates-changed={
                storedRows !== undefined && areOthers(rows, storedRows) ? '' : undefined
              }
              mix={[tableStyle, ref(start)]}
            >
              <span aria-hidden="true" mix={headStyle}>
                Den
              </span>
              <span aria-hidden="true" mix={headStyle}>
                Začátek
              </span>
              <span aria-hidden="true" mix={[headStyle, estimateHeadStyle]}>
                {tied`Odhad z kalendářů`}
              </span>
              {rows.map((row, index) => {
                let estimate = shown[index]!
                let busy = estimate.status === 'known' ? (estimate.said?.busy ?? []) : []
                let whoId = `slot-busy-${row.key}`
                return (
                  <div key={row.key} mix={rowStyle}>
                    <Field
                      error={row.error?.field === 'day' ? row.error.message : undefined}
                      id={`slot-day-${row.key}`}
                    >
                      <FieldInput
                        aria-label={`Den ${nameOfDate(index)}`}
                        defaultValue={row.day}
                        min={minDay}
                        mix={on('change', (event) =>
                          edit(row.key, 'day', event.currentTarget.value),
                        )}
                        name="slot_day"
                        type="date"
                      />
                    </Field>
                    <Field
                      describedBy={`slot-estimate-${row.key}`}
                      error={row.error?.field === 'time' ? row.error.message : undefined}
                      id={`slot-time-${row.key}`}
                    >
                      <FieldInput
                        aria-label={`Začátek ${nameOfDate(index)}`}
                        defaultValue={row.time}
                        mix={on('change', (event) =>
                          edit(row.key, 'time', event.currentTarget.value),
                        )}
                        name="slot_time"
                        step={300}
                        type="time"
                      />
                    </Field>
                    <DateEstimateCell
                      dateName={nameOf(index)}
                      estimate={estimate}
                      id={`slot-estimate-${row.key}`}
                      isOpen={row.isOpen}
                      onToggle={() => toggle(row.key)}
                      waitKey={row.asked}
                      whoId={whoId}
                    />
                    {row.isOpen && busy.length > 0 ? (
                      <TallyWho id={whoId} mix={whoStyle}>
                        {whoText(busy)}
                      </TallyWho>
                    ) : null}
                    <Button
                      aria-label={`Odebrat ${nameOf(index)}`}
                      disabled={
                        rows.length === 1 && (!areOnlyNew || (row.day === '' && row.time === ''))
                      }
                      mix={[removeStyle, on('click', () => remove(row.key))]}
                      size="sm"
                      tone="neutral"
                      variant="ghost"
                    >
                      <IconX />
                    </Button>
                  </div>
                )
              })}
            </div>
          </div>
          <RowNote kind={noteKind(shown)} />
          <span class="vdm-sr-only" role="status">
            {message}
          </span>
          <Button mix={[addStyle, on('click', add)]} size="sm" tone="neutral" variant="outline">
            Přidat termín
          </Button>
        </>
      )
    }
  },
)
