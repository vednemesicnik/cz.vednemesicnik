import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { FieldError } from '@vednemesicnik/ui/public/field-error/component.tsx'
import { IconCalendar } from '@vednemesicnik/ui/public/icon-calendar/component.tsx'
import { RadioTile } from '@vednemesicnik/ui/public/radio-tile/component.tsx'
import { RadioTileGroup } from '@vednemesicnik/ui/public/radio-tile-group/component.tsx'
import { WAITING_INK } from '@vednemesicnik/ui/public/waiting-ink.ts'

import type { VoteValue } from '../../data/meetings.server.ts'
import type { Availability } from '../../calendar/free-busy.server.ts'
import { OWN_CALENDAR_LABELS } from '../../domain/estimate.ts'
import { choiceName, VOTE_LABELS, VOTE_VALUES } from '../../domain/votes.ts'

export type VoteRowProps = {
  /** What the voter's own calendar says of the date; nothing when the form says nothing of it. */
  calendar?: Availability
  /** The choice drawn as made: the vote sent, or what a refused form came back with. */
  choice: VoteValue | null
  /** `úterý 1. prosince`. */
  day: string
  /** Why the vote was refused at this date. */
  error?: string
  /** Focus lands on its first choice: the first date a refused vote left without one. */
  hasFocus?: boolean
  /** The voter sent a vote without this date: it was added since (`13f`). */
  isWithoutVote: boolean
  slotId: number
  /** `18:00–19:30`, or `18:00–19:30 SEČ` when the dates share no zone (`13k`). */
  time: string
}

/* One date of `13a`'s box, the box's rows parted by a hairline. The row is the container the
   tiles' place is decided by: its own width, not the window's, since the panel takes 224 px. */
const rowStyle = css({
  borderBottom: '1px solid var(--border)',
  containerType: 'inline-size',
  padding: '14px 16px',
  '&:last-child': { borderBottom: 0 },
})

/* The tiles under the date, each a third of the row; beside it while the row leaves the date
   about 140 px next to three tiles of about 490 px (`13c`, the design system's note). */
const layoutStyle = css({
  alignItems: 'center',
  display: 'grid',
  gap: '10px',
  gridTemplateColumns: 'minmax(0, 1fr)',
  '@container (width >= 700px)': {
    gap: '16px',
    gridTemplateColumns: 'minmax(140px, 1fr) minmax(0, 520px)',
  },
})

const whenStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '2px',
  minWidth: 0,
})

const dayStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)',
})

const timeStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)' })

/* The icon and its words wrap as one, so the icon never ends a line. */
const calendarStyle = css({ whiteSpace: 'nowrap' })

const iconStyle = css({ marginInlineEnd: '4px', verticalAlign: '-1px' })

/* _zatím bez vašeho hlasu_ asks a step of the reader, so it takes the attention ink. */
const withoutVoteStyle = css({ ...WAITING_INK, fontSize: 'var(--font-size-sm)' })

const tilesStyle = css({ '--vdm-cols': '3' })

/* The date and, when the vote was refused, why: before the tiles, where a reader starts, as the
   design system puts a group's error before its choices. */
const dateColumnStyle = css({ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 })

/**
 * One proposed date of the vote (`13a`, `13c`, `13f`): the date, and _Můžu_, _Když to bude nutné_,
 * _Nemůžu_ as tiles in the answer's colour, a radio group named by the whole date.
 */
export function VoteRow(handle: Handle<VoteRowProps>) {
  let dateId = `vote-row-date-${handle.id}`
  let errorId = `vote-row-error-${handle.id}`

  return () => {
    let {
      calendar,
      choice,
      day,
      error,
      hasFocus = false,
      isWithoutVote,
      slotId,
      time,
    } = handle.props
    return (
      <div mix={rowStyle}>
        <div mix={layoutStyle}>
          <div mix={dateColumnStyle}>
            <span id={dateId} mix={whenStyle}>
              <span mix={dayStyle}>{day}</span>
              <span mix={timeStyle}>
                {time}
                {calendar === undefined ? null : (
                  <>
                    {' · '}
                    <span mix={calendarStyle}>
                      {calendar === 'unknown' ? null : <IconCalendar mix={iconStyle} size={12} />}
                      {OWN_CALENDAR_LABELS[calendar]}
                    </span>
                  </>
                )}
              </span>
              {isWithoutVote ? <span mix={withoutVoteStyle}>zatím bez vašeho hlasu</span> : null}
            </span>
            {error === undefined ? null : <FieldError id={errorId}>{error}</FieldError>}
          </div>
          <RadioTileGroup
            aria-describedby={error === undefined ? undefined : errorId}
            aria-labelledby={dateId}
            mix={tilesStyle}
            role="radiogroup"
          >
            {VOTE_VALUES.map((value, index) => (
              <RadioTile
                autofocus={hasFocus && index === 0}
                checked={choice === value}
                name={choiceName(slotId)}
                tone={value}
                value={value}
              >
                {VOTE_LABELS[value]}
              </RadioTile>
            ))}
          </RadioTileGroup>
        </div>
      </div>
    )
  }
}
