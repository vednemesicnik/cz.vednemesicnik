import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../routes.ts'
import { CalendarName } from './calendar-name.tsx'
import { CANCEL_TEXT, cancelOpenLinkText, cancelRecipientsText } from './cancel-text.ts'
import { eventGuestsText } from './event-guests-text.ts'
import { guestsToldText } from './guest-news-text.ts'

/** `14q`: what cancelling the meeting does, with `14r`'s sentence after one that did not go through. */
export type CancelQuestion = {
  /** Why the last attempt did not cancel the meeting (`14r`). */
  error?: string
  /**
   * A confirmed meeting's event, which is deleted, so Google tells everybody it invites; `null`
   * before a date is confirmed, when the app writes to the recipients.
   */
  event: {
    /** The calendar the event is in, which may no longer be the picked one. */
    calendarName: string
    /** Of those invited, the ones outside the domain. */
    guests: number
    /** Everybody the event invites, the organiser included. */
    invited: number
    window: string
  } | null
  /** The open link holds: whoever has it only from a chat gets no e-mail. */
  hasOpenLink: boolean
  kind: 'cancel'
  /** Everybody invited but the organiser. */
  recipients: number
  title: string
  /** Of the recipients, those who have not voted. */
  withoutVote: number
}

export type CancelDialogProps = { meetingKey: string; question: CancelQuestion }

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/* The meeting on a line of its own, since its title may have 120 characters. */
const meetingStyle = css({ fontWeight: 'var(--font-weight-semibold)', overflowWrap: 'anywhere' })

/* The confirmed date under it, which people lose. */
const dateStyle = css({ display: 'block', fontWeight: 'var(--font-weight-regular)' })

/**
 * _Zrušit schůzku?_ (`14q`): which meeting, who is told and by whom, and that it is final. _Zpět_
 * holds the focus, so Enter on arrival cancels nothing. Both lock while the answer is awaited: the
 * write finishes without the dialog too.
 */
export function CancelDialog(handle: Handle<CancelDialogProps>) {
  return () => {
    let { meetingKey, question } = handle.props
    return (
      <Dialog maxWidth="520px">
        <form
          action={routes.meetings.cancel.href({ key: meetingKey })}
          method="post"
          mix={formStyle}
        >
          <CsrfField />
          <DialogTitle>{CANCEL_TEXT.title}</DialogTitle>
          <DialogBody>
            {question.error === undefined ? null : <Callout tone="error">{question.error}</Callout>}
            <DialogText mix={meetingStyle}>
              {question.title}
              {question.event === null ? null : (
                <span mix={dateStyle}>{question.event.window}</span>
              )}
            </DialogText>
            <DialogText>
              {question.event === null ? (
                cancelRecipientsText(question.recipients, question.withoutVote)
              ) : (
                <>
                  {tied`Událost se smaže z kalendáře `}
                  <CalendarName name={question.event.calendarName} />
                  {/* Nobody but the organiser is invited: Google has no guest to tell. */}
                  {question.event.invited === 1
                    ? '.'
                    : tied`. Kalendář Google pošle zrušení ${eventGuestsText(question.event)}.`}
                  {question.event.guests === 0 ? null : ` ${guestsToldText(question.event.guests)}`}
                </>
              )}
            </DialogText>
            {question.hasOpenLink ? (
              <DialogText>{cancelOpenLinkText(question.recipients)}</DialogText>
            ) : null}
            <DialogText>{CANCEL_TEXT.final}</DialogText>
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{
                hasFocus: true,
                href: routes.meetings.show.href({ key: meetingKey }),
                label: 'Zpět',
              }}
              label={CANCEL_TEXT.action}
              pendingLabel={CANCEL_TEXT.pending}
              size="sm"
              tone="danger"
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
