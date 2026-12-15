import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'

import type { CancelAttempt } from '../../data/event-delete.server.ts'
import { routes } from '../../routes.ts'
import {
  CANCEL_TEXT,
  cancelAttemptFailedText,
  cancelAttemptText,
  cancelUnknownText,
} from './cancel-text.ts'

export type CancelAttemptCalloutProps = {
  attempt: CancelAttempt
  /** Whether the calendar answered when the page was opened. */
  isCalendarAnswering: boolean
  meetingKey: string
}

const textStyle = css({ margin: '0 0 8px' })

const attemptStyle = css({ display: 'block', fontSize: 'var(--font-size-sm)', marginTop: '4px' })

/**
 * What became of a cancellation that did not end at once (`14s`), for the organiser alone: an error
 * once the event turned out to be there still, a warning while nobody knows. It stays until the next
 * attempt, a change of the meeting or its end, since people still mean to come.
 */
export function CancelAttemptCallout(handle: Handle<CancelAttemptCalloutProps>) {
  return () => {
    let { attempt, isCalendarAnswering, meetingKey } = handle.props
    let hasFailed = attempt.failedAt !== null
    return (
      <Callout tone={hasFailed ? 'error' : 'warning'}>
        <p mix={textStyle}>
          {hasFailed
            ? cancelAttemptFailedText(attempt.sentAt)
            : cancelUnknownText(isCalendarAnswering)}
          {hasFailed ? null : <span mix={attemptStyle}>{cancelAttemptText(attempt.sentAt)}</span>}
        </p>
        <CalloutActions>
          <ButtonLink
            data-rmx-document
            href={routes.meetings.askCancel.href({ key: meetingKey })}
            size="sm"
            variant="outline"
          >
            {CANCEL_TEXT.action}
          </ButtonLink>
        </CalloutActions>
      </Callout>
    )
  }
}
