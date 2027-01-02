import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import { RadioRowDetail } from '@vednemesicnik/ui/public/radio-row-detail/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'
import { RadioRowTag } from '@vednemesicnik/ui/public/radio-row-tag/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { longDay, wallTime } from '../../domain/time.ts'
import type { SlotTotals } from '../../domain/votes.ts'
import { routes } from '../../routes.ts'
import { CalendarName } from './calendar-name.tsx'
import { CHANGE_DATE_TEXT, votersText } from './change-date-text.ts'
import { CONFIRMED_TEXT } from './confirmed-text.ts'
import { eventGuestsText } from './event-guests-text.ts'
import { guestsToldText } from './guest-news-text.ts'
import { totalsText } from './totals-text.ts'

/** The field of the new date, by the proposed date's id. */
export const SLOT_FIELD = 'slot'

/** The field of the event's time as the dialog shows it, so a change made elsewhere is noticed. */
export const FROM_FIELD = 'from'

export type ChangeDateOption = {
  endsAt: Temporal.PlainDateTime
  id: string
  /** Nobody voted for it, as for a date added after the votes. */
  isWithoutVotes: boolean
  /** _Nejvíc Můžu_ among the dates on offer. */
  isLeading: boolean
  startsAt: Temporal.PlainDateTime
  totals: SlotTotals
}

/** `14w`: the dates to move a confirmed meeting to, with `14x`'s sentence after a change that failed. */
export type ChangeDateQuestion = {
  /** The calendar the event is in, which may no longer be the picked one. */
  calendarName: string
  /** The date as the refused send left it; nothing is chosen on arrival. */
  chosen: string | null
  /** When the event stands, and whether somebody moved it there in the calendar. */
  current: { endsAt: Temporal.PlainDateTime; isMoved: boolean; startsAt: Temporal.PlainDateTime }
  /** The dates to choose from, at least one. */
  dates: readonly ChangeDateOption[]
  /** Why the last change did not go through (`14x`). */
  error: string | null
  /** Of those invited, the ones outside the domain. */
  guests: number
  /** Everybody the event invites, the organiser included. */
  invited: number
  /** The form came without a date. */
  isMissing: boolean
  kind: 'change-date'
  title: string
  voted: number
}

export type ChangeDateDialogProps = { meetingKey: string; question: ChangeDateQuestion }

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/* The meeting on a line of its own, since its title may have 120 characters. */
const meetingStyle = css({
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontWeight: 'var(--font-weight-semibold)',
  gap: '2px',
  overflowWrap: 'anywhere',
})

/* The date that holds, under it. */
const currentStyle = css({ fontWeight: 'var(--font-weight-regular)' })

/* What is said about a date, on a line under it. */
const noteStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  fontWeight: 'var(--font-weight-regular)',
})

/* The only date left, in the group's place of the choices. */
const lastDateStyle = css({
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: '15px',
  fontWeight: 'var(--font-weight-medium)',
  gap: '2px',
})

/* A narrow row breaks between the day and the time, never inside the time. */
const timeStyle = css({ whiteSpace: 'nowrap' })

/** `středa 2. prosince, 18:00–19:30`, one part of a row. */
function DateName(
  handle: Handle<{ endsAt: Temporal.PlainDateTime; startsAt: Temporal.PlainDateTime }>,
) {
  return () => {
    let { endsAt, startsAt } = handle.props
    return (
      <span>
        {longDay(startsAt.toPlainDate())},{' '}
        <span mix={timeStyle}>
          {wallTime(startsAt)}–{wallTime(endsAt)}
        </span>
      </span>
    )
  }
}

function votesText({ isWithoutVotes, totals }: ChangeDateOption): string {
  return isWithoutVotes ? CHANGE_DATE_TEXT.noVotes : totalsText(totals)
}

/**
 * _Změnit termín_ (`14w`, `14x`): the date that holds, the other proposed dates with their votes,
 * and whom Google tells. Nothing is chosen on arrival, since sending writes to everybody invited.
 * The focus starts on the first date, on the sentence after a change that did not go through, and
 * on _Zpět_ when a single date is left and Enter would send it.
 */
export function ChangeDateDialog(handle: Handle<ChangeDateDialogProps>) {
  return () => {
    let { meetingKey, question } = handle.props
    let { current, dates, error } = question
    let [first] = dates
    let lastDate = dates.length === 1 ? first : undefined
    return (
      <Dialog maxWidth="520px">
        {/* A whole page loads (`data-rmx-document`), since `autofocus` only takes effect when a
            document loads. */}
        <form
          action={routes.meetings.changeDate.href({ key: meetingKey })}
          data-rmx-document
          method="post"
          mix={formStyle}
        >
          <CsrfField />
          <input
            name={FROM_FIELD}
            type="hidden"
            value={`${current.startsAt.toString()}/${current.endsAt.toString()}`}
          />
          <DialogTitle>{CHANGE_DATE_TEXT.action}</DialogTitle>
          <DialogBody>
            {error === null ? null : (
              <div autofocus tabIndex={-1}>
                <Callout tone="error">{error}</Callout>
              </div>
            )}
            <DialogText mix={meetingStyle}>
              <span>{question.title}</span>
              <span mix={currentStyle}>
                {CHANGE_DATE_TEXT.current}{' '}
                <DateName endsAt={current.endsAt} startsAt={current.startsAt} />
              </span>
              {current.isMoved ? <span mix={noteStyle}>{CONFIRMED_TEXT.moved}</span> : null}
            </DialogText>
            <FieldGroup
              error={question.isMissing ? CHANGE_DATE_TEXT.missing : undefined}
              hint={
                lastDate === undefined || question.voted === 0
                  ? votersText(question.voted, question.invited)
                  : undefined
              }
            >
              <FieldGroupLegend>{CHANGE_DATE_TEXT.newDate}</FieldGroupLegend>
              {lastDate === undefined ? (
                <RadioRowGroup>
                  {dates.map((date) => (
                    <RadioRow
                      autofocus={(error === null && date === first) || undefined}
                      checked={date.id === question.chosen}
                      name={SLOT_FIELD}
                      value={String(date.id)}
                    >
                      <DateName endsAt={date.endsAt} startsAt={date.startsAt} />
                      {date.isLeading ? <RadioRowTag>Nejvíc Můžu</RadioRowTag> : null}
                      {/* With no vote at all the hint says it once for every date. */}
                      {question.voted === 0 ? null : (
                        <RadioRowDetail>{votesText(date)}</RadioRowDetail>
                      )}
                    </RadioRow>
                  ))}
                </RadioRowGroup>
              ) : (
                <div mix={lastDateStyle}>
                  <input name={SLOT_FIELD} type="hidden" value={String(lastDate.id)} />
                  <DateName endsAt={lastDate.endsAt} startsAt={lastDate.startsAt} />
                  {question.voted === 0 ? null : <span mix={noteStyle}>{votesText(lastDate)}</span>}
                </div>
              )}
            </FieldGroup>
            <DialogText>
              {tied`Událost se přesune v kalendáři `}
              <CalendarName name={question.calendarName} />
              {/* Nobody but the organiser is invited: Google has no guest to tell. */}
              {question.invited === 1
                ? '.'
                : tied`. Kalendář Google pošle změnu termínu ${eventGuestsText(question)}.`}
              {question.guests === 0 ? null : ` ${guestsToldText(question.guests)}`}
            </DialogText>
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{
                hasFocus: error === null && lastDate !== undefined,
                href: routes.meetings.show.href({ key: meetingKey }),
                label: 'Zpět',
              }}
              label={CHANGE_DATE_TEXT.action}
              pendingLabel={CHANGE_DATE_TEXT.pending}
              size="sm"
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
