import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { HeadingCount } from '@vednemesicnik/ui/public/heading-count/component.tsx'
import { ListBox } from '@vednemesicnik/ui/public/list-box/component.tsx'

import type { Meeting } from '../../data/meetings.server.ts'
import { datesToPick } from '../../domain/dates-to-pick.ts'
import { isTieBroken, type OverviewTable, withoutVote } from '../../domain/votes.ts'
import { CONFIRMED_TEXT } from './confirmed-text.ts'
import { DateToPick } from './date-to-pick.tsx'
import { DATES_TEXT, votedText } from './dates-text.ts'
import { WithoutVote } from './without-vote.tsx'

export type DatesSectionProps = {
  meeting: Meeting
  overview: OverviewTable
  /** Why nobody can be reminded now, in place of _Připomenout_ (`14j`). */
  reminderRefusal: string | null
}

const listStyle = css({
  /* The tint of a leading date keeps inside the frame's corners. */
  borderRadius: 'calc(var(--radius-lg) - 1px)',
  listStyle: 'none',
  margin: 0,
  overflow: 'clip',
  padding: 0,
})

const noteStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: 0,
})

/**
 * _Termíny_ (`40b`): the dates the organiser picks from, the best first, over the table that keeps
 * them by time. For the organiser alone, while people vote and while a date is being picked: the
 * order would advise anybody still to vote.
 */
export function DatesSection(handle: Handle<DatesSectionProps>) {
  return () => {
    let { meeting, overview, reminderRefusal } = handle.props
    return (
      <DetailSection>
        <DetailSectionTitle>
          {DATES_TEXT.title}
          <HeadingCount>{votedText(overview)}</HeadingCount>
        </DetailSectionTitle>
        <ListBox>
          <ol mix={listStyle} role="list">
            {datesToPick(meeting, overview).map((date) => (
              <DateToPick
                date={date}
                durationMinutes={meeting.durationMinutes}
                meetingKey={meeting.key}
              />
            ))}
          </ol>
        </ListBox>
        {overview.isBegunSkipped ? <p mix={noteStyle}>{CONFIRMED_TEXT.begunSkipped}</p> : null}
        {isTieBroken(overview.columns) ? <p mix={noteStyle}>{DATES_TEXT.tieBroken}</p> : null}
        <WithoutVote
          isVoting={meeting.state === 'voting'}
          meetingKey={meeting.key}
          people={withoutVote(meeting)}
          reminderRefusal={reminderRefusal}
        />
      </DetailSection>
    )
  }
}
