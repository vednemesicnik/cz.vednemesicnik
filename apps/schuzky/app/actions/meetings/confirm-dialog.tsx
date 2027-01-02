import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { Check } from '@vednemesicnik/ui/public/check/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { longDay, wallTime } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { CalendarName } from './calendar-name.tsx'
import { CONFIRM_TEXT } from './confirm-text.ts'
import { eventGuestsText } from './event-guests-text.ts'
import { guestsToldText } from './guest-news-text.ts'

/** The field of `14c`'s Meet box. */
export const MEET_FIELD = 'meet'

/** Sent in place of the locked Meet box by whoever wanted the link (`14ae`). */
export const MEET_WANTED_FIELD = 'meet_wanted'

/** `14c`: the date chosen under _Vybrat_, with `14k`'s sentence after a confirmation that did not go through. */
export type ConfirmQuestion = {
  /** Where the event goes, and whether a Meet link can be made there (`14ae`). */
  calendar: { hasMeet: boolean; name: string }
  endsAt: Temporal.PlainDateTime
  /** Why the last confirmation did not go through, or that it still runs (`14k`). */
  error?: { message: string; tone: 'error' | 'info' }
  /**
   * The Meet box as the meeting asked for it, or as the refused send left it. In a calendar without
   * Meet the box is locked, and this says that the organiser wanted it.
   */
  hasMeet: boolean
  /** Everybody the event invites, the organiser included. */
  invited: number
  kind: 'confirm'
  /** Of them, the guests: invited outside the domain. */
  guests: number
  slotId: string
  startsAt: Temporal.PlainDateTime
}

export type ConfirmDialogProps = { meetingKey: string; question: ConfirmQuestion }

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/** `Potvrdit úterý 1. prosince, 18:00–19:30?` (`14c`). */
export function confirmTitle(startsAt: Temporal.PlainDateTime, endsAt: Temporal.PlainDateTime) {
  return `Potvrdit ${longDay(startsAt.toPlainDate())}, ${wallTime(startsAt)}–${wallTime(endsAt)}?`
}

/**
 * _Potvrdit termín_ (`14c`, `14k`): the date, where the event goes, Meet, and who Google invites.
 * Until #1357 the event goes to the association's calendar alone, so the dialog names it instead
 * of offering a choice. A confirmation that did not go through says why at the top of the body.
 *
 * In a calendar without Meet (`14ae`) the box is locked, so nothing is sent for it, and whoever
 * wanted the link confirms without it in so many words. That they wanted it is sent beside, so the
 * dialog says the same after another failure.
 */
export function ConfirmDialog(handle: Handle<ConfirmDialogProps>) {
  return () => {
    let { meetingKey, question } = handle.props
    let { calendar } = question
    let isMeetMissed = question.hasMeet && !calendar.hasMeet
    let callout =
      question.error ??
      (isMeetMissed ? { message: CONFIRM_TEXT.meetWanted, tone: 'warning' as const } : null)
    return (
      <Dialog maxWidth="520px">
        {/* A whole page loads (`data-rmx-document`): `autofocus` only takes effect when a document
            loads, and the runtime would leave a checked box checked once it is locked. */}
        <form
          action={routes.meetings.confirm.href({
            key: meetingKey,
            slot: String(question.slotId),
          })}
          data-rmx-document
          method="post"
          mix={formStyle}
        >
          <CsrfField />
          {isMeetMissed ? <input name={MEET_WANTED_FIELD} type="hidden" value="on" /> : null}
          <DialogTitle>{confirmTitle(question.startsAt, question.endsAt)}</DialogTitle>
          <DialogBody>
            {callout === null ? null : <Callout tone={callout.tone}>{callout.message}</Callout>}
            <DialogText>
              {tied`Událost se zapíše do kalendáře `}
              <CalendarName name={calendar.name} />
              {tied`. Uvidí ji všichni s účtem na doméně.`}
            </DialogText>
            <Check
              defaultChecked={question.hasMeet && calendar.hasMeet}
              disabled={!calendar.hasMeet}
              hint={calendar.hasMeet ? undefined : CONFIRM_TEXT.meetNotAllowed}
              name={MEET_FIELD}
              value="on"
            >
              {CONFIRM_TEXT.meet}
            </Check>
            <DialogText>
              {tied`Kalendář Google pošle pozvánku ${eventGuestsText(question)}. Na pozvánku odpovídají v kalendáři.`}
              {question.guests === 0 ? null : ` ${guestsToldText(question.guests)}`}
            </DialogText>
          </DialogBody>
          <DialogActions>
            <DialogCancel autofocus href={routes.meetings.show.href({ key: meetingKey })}>
              Zpět
            </DialogCancel>
            <PendingSubmit
              label={isMeetMissed ? CONFIRM_TEXT.actionWithoutMeet : CONFIRM_TEXT.action}
              pendingLabel={CONFIRM_TEXT.pending}
              size="sm"
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
