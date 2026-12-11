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

/** `14c`: the date chosen under _Vybrat_, with `14d`'s sentence after a refused confirmation. */
export type ConfirmQuestion = {
  endsAt: Temporal.PlainDateTime
  /** Why the last confirmation did not go through (`14d`). */
  error?: string
  /** The Meet box as the meeting asked for it, or as the refused send left it. */
  hasMeet: boolean
  /** Everybody the event invites, the organiser included. */
  invited: number
  kind: 'confirm'
  /** Of them, invited outside the domain. */
  outside: number
  slotId: number
  startsAt: Temporal.PlainDateTime
}

export type ConfirmDialogProps = { meetingKey: string; question: ConfirmQuestion }

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/** `Potvrdit úterý 1. prosince, 18:00–19:30?` (`14c`). */
export function confirmTitle(startsAt: Temporal.PlainDateTime, endsAt: Temporal.PlainDateTime) {
  return `Potvrdit ${longDay(startsAt.toPlainDate())}, ${wallTime(startsAt)}–${wallTime(endsAt)}?`
}

/** `všem 9 pozvaným, včetně 3 mimo doménu` (`14c`). */
function whoText(invited: number, outside: number): string {
  let all = `všem ${invited} pozvaným`
  return outside === 0 ? all : `${all}, včetně ${outside} mimo doménu`
}

/**
 * _Potvrdit termín_ (`14c`, `14d`): the date, where the event goes, Meet, and who Google invites.
 * Until #1357 the event goes to the association's calendar alone, so the dialog names it instead
 * of offering a choice. The error stands over the choice it concerns.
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
            {question.error === undefined ? null : <Callout tone="error">{question.error}</Callout>}
            <DialogText>
              {tied`Událost se zapíše do kalendáře spolku Schůzky spolku, který vidí všichni s účtem na doméně.`}
            </DialogText>
            <Check defaultChecked={question.hasMeet} name={MEET_FIELD} value="on">
              Přidat odkaz na Google Meet
            </Check>
            <DialogText>
              {tied`Kalendář Google pošle pozvánku ${whoText(question.invited, question.outside)}. Na pozvánku odpovídají v kalendáři.`}
            </DialogText>
          </DialogBody>
          <DialogActions>
            <DialogCancel autofocus href={routes.meetings.show.href({ key: meetingKey })}>
              Zpět
            </DialogCancel>
            <PendingSubmit
              label="Potvrdit a pozvat"
              pendingLabel={tied`Zapisuje se do kalendáře…`}
              size="sm"
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
