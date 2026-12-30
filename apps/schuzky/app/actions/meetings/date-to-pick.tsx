import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Disclosure } from '@vednemesicnik/ui/public/disclosure/component.tsx'

import type { DateToPick as DateToPickFacts } from '../../domain/dates-to-pick.ts'
import { BEGUN_LABEL } from '../../domain/public/estimate-words.ts'
import { longDay, shortDay, timeRange } from '../../domain/time.ts'
import { type NamedPerson, VOTE_LABELS, VOTE_VALUES } from '../../domain/votes.ts'
import { routes } from '../../routes.ts'
import { DATES_TEXT, MANY_NAMES, peopleCount } from './dates-text.ts'
import { PersonNames } from './person-names.tsx'
import { VoteBar } from './vote-bar.tsx'

export type DateToPickProps = {
  date: DateToPickFacts
  durationMinutes: number
  meetingKey: string
}

/* The date beside its button, everything else across both. */
const rowStyle = css({
  alignItems: 'center',
  display: 'grid',
  fontFamily: 'var(--font-family)',
  gap: '8px 12px',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  padding: '14px 16px',
  '& + &': { borderTop: '1px solid var(--border)' },
  '&[data-leading]': { backgroundColor: 'var(--bg-accent)' },
  '& > :nth-child(n + 3)': { gridColumn: '1 / -1' },
})

const whenStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  minWidth: 0,
})

const tagStyle = css({
  color: 'var(--link-strong)',
  display: 'block',
  fontSize: '11px',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.4,
})

const dayStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.4,
})

/* A time too long for the line goes whole under the day. */
const timeStyle = css({ whiteSpace: 'nowrap' })

const begunStyle = css({ color: 'var(--text-secondary)', fontSize: '13px' })

/* The first two counts have drawn widths, so that the counts stand under one another from date to
   date; where the third does not fit beside them, it goes whole under the first (`32c`). */
const totalsStyle = css({
  color: 'var(--text-secondary)',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: '13px',
  fontVariantNumeric: 'tabular-nums',
  gap: '2px 12px',
  lineHeight: 1.4,
  margin: 0,
  '& > :nth-child(1)': { width: '68px' },
  '& > :nth-child(2)': { width: '144px' },
})

const figureStyle = css({
  color: 'var(--text-primary)',
  fontWeight: 'var(--font-weight-semibold)',
})

const namesLineStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
  overflowWrap: 'anywhere',
  textWrap: 'pretty',
})

const namesStyle = css({
  color: 'var(--text-primary)',
  fontWeight: 'var(--font-weight-medium)',
})

/* Its line is taller than a line of names, and the row's own gap is enough around it. Of two under
   one another the lower gives back only what is left of that gap, so their lines never overlap. */
const moreStyle = css({
  marginBlock: '-6px',
  '&[open]': { marginBlockEnd: 0 },
  '[data-disclosure] + &': { marginBlockStart: '-2px' },
})

/** `Nemůžu: Jana Svobodová a Karel Černý`, nothing for nobody. */
function namesLine(label: string, people: readonly NamedPerson[]) {
  return people.length === 0 ? null : (
    <p mix={namesLineStyle}>
      {label}:{' '}
      <span mix={namesStyle}>
        <PersonNames people={people} />
      </span>
    </p>
  )
}

/**
 * One date of the organiser's _Termíny_ (`40b`): what was voted, whom it does not suit, and
 * _Vybrat_, or _už začal_ in its place. Who has voted but not on this date is named apart (`14ag`),
 * since nobody knows yet whether it suits them.
 */
export function DateToPick(handle: Handle<DateToPickProps>) {
  return () => {
    let { date, durationMinutes, meetingKey } = handle.props
    let { column, maybe, no, unvoted, withoutVote } = date
    let day = column.startsAt.toPlainDate()
    let time = timeRange(column.startsAt, durationMinutes)
    let unsuited = (
      <>
        {namesLine(VOTE_LABELS.no, no)}
        {namesLine(VOTE_LABELS.maybe, maybe)}
      </>
    )
    return (
      <li data-leading={column.isLeading ? '' : undefined} mix={rowStyle}>
        <div mix={whenStyle}>
          {column.isLeading ? <span mix={tagStyle}>Nejvíc Můžu</span> : null}
          <span mix={dayStyle}>{shortDay(day)}</span> <span mix={timeStyle}>{time}</span>
        </div>
        {column.hasBegun ? (
          <span mix={begunStyle}>{BEGUN_LABEL}</span>
        ) : (
          <ButtonLink
            aria-label={`Vybrat ${longDay(day)}, ${time}`}
            data-rmx-document
            href={routes.meetings.askConfirm.href({ key: meetingKey, slot: column.slotId })}
            size="sm"
            variant={column.isLeading ? 'solid' : 'outline'}
          >
            {DATES_TEXT.pick}
          </ButtonLink>
        )}
        <VoteBar totals={column} unvoted={unvoted} />
        <p mix={totalsStyle}>
          {VOTE_VALUES.map((value) => (
            <span>
              <span mix={figureStyle}>{column[value]}</span> {VOTE_LABELS[value]}
            </span>
          ))}
        </p>
        {Math.max(maybe.length, no.length) < MANY_NAMES ? (
          unsuited
        ) : (
          <Disclosure mix={moreStyle} summary={DATES_TEXT.unsuited} variant="quiet">
            {unsuited}
          </Disclosure>
        )}
        {withoutVote.length < MANY_NAMES ? (
          namesLine(DATES_TEXT.withoutVoteHere, withoutVote)
        ) : (
          <Disclosure
            mix={moreStyle}
            summary={peopleCount(DATES_TEXT.withoutVoteHere, withoutVote.length)}
            variant="quiet"
          >
            <p mix={namesLineStyle}>
              <span mix={namesStyle}>
                <PersonNames people={withoutVote} />
              </span>
            </p>
          </Disclosure>
        )}
      </li>
    )
  }
}
