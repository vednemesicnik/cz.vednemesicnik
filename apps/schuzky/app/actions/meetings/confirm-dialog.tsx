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

/** The field of `14c`'s Meet box. */
export const MEET_FIELD = 'meet'

/** `14c`: the date chosen under _Vybrat_, with `14k`'s sentence after a confirmation that did not go through. */
export type ConfirmQuestion = {
  endsAt: Temporal.PlainDateTime
  /** Why the last confirmation did not go through, or that it still runs (`14k`). */
  error?: { message: string; tone: 'error' | 'info' }
  /** The Meet box as the meeting asked for it, or as the refused send left it. */
  hasMeet: boolean
  /** Everybody the event invites, the organiser included. */
  invited: number
  kind: 'confirm'
  /** Of them, the guests: invited outside the domain. */
  guests: number
  slotId: number
  startsAt: Temporal.PlainDateTime
}

export type ConfirmDialogProps = { meetingKey: string; question: ConfirmQuestion }

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/** `Potvrdit úterý 1. prosince, 18:00–19:30?` (`14c`). */
export function confirmTitle(startsAt: Temporal.PlainDateTime, endsAt: Temporal.PlainDateTime) {
  return `Potvrdit ${longDay(startsAt.toPlainDate())}, ${wallTime(startsAt)}–${wallTime(endsAt)}?`
}

/** `všem 9 pozvaným včetně 3 hostů` (`14c`; copy `qid6ne56`). */
function whoText(invited: number, guests: number): string {
  let all = `všem ${invited} pozvaným`
  if (guests === 0) return all
  return `${all} včetně ${guests} ${guests === 1 ? 'hosta' : 'hostů'}`
}

/**
 * _Potvrdit termín_ (`14c`, `14k`): the date, where the event goes, Meet, and who Google invites.
 * Until #1357 the event goes to the association's calendar alone, so the dialog names it instead
 * of offering a choice. A confirmation that did not go through says why at the top of the body.
 */
export function ConfirmDialog(handle: Handle<ConfirmDialogProps>) {
  return () => {
    let { meetingKey, question } = handle.props
    return (
      <Dialog maxWidth="520px">
        <form
          action={routes.meetings.confirm.href({
            key: meetingKey,
            slot: String(question.slotId),
          })}
          method="post"
          mix={formStyle}
        >
          <CsrfField />
          <DialogTitle>{confirmTitle(question.startsAt, question.endsAt)}</DialogTitle>
          <DialogBody>
            {question.error === undefined ? null : (
              <Callout tone={question.error.tone}>{question.error.message}</Callout>
            )}
            <DialogText>
              {tied`Událost se zapíše do kalendáře `}
              <strong>Schůzky spolku</strong>
              {tied`. Uvidí ji všichni s účtem na doméně.`}
            </DialogText>
            <Check defaultChecked={question.hasMeet} name={MEET_FIELD} value="on">
              Přidat odkaz na Google Meet
            </Check>
            <DialogText>
              {tied`Kalendář Google pošle pozvánku ${whoText(question.invited, question.guests)}. Na pozvánku odpovídají v kalendáři.`}
            </DialogText>
          </DialogBody>
          <DialogActions>
            <DialogCancel autofocus href={routes.meetings.show.href({ key: meetingKey })}>
              Zpět
            </DialogCancel>
            <PendingSubmit
              label="Potvrdit a pozvat"
              pendingLabel={tied`Termín se potvrzuje…`}
              size="sm"
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
