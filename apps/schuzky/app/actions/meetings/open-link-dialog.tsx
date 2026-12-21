import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Check } from '@vednemesicnik/ui/public/check/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { FIELDS } from '../../domain/meeting-form.ts'
import { routes } from '../../routes.ts'

/** The field of the link a dialog replaces or turns off (`17b`, the two-tab rows). */
export const REPLACING_FIELD = 'replacing'

/** A question about the open link, drawn over the meeting's page at its own address. */
export type OpenLinkQuestion =
  /** `17a`: turning it on, with the votes' choice as the meeting stands. */
  | { areVotesVisible: boolean; hasVotes: boolean; kind: 'on' }
  /** `17b`: _Vydat nový odkaz_ or _Vypnout odkaz_, for the link the page showed. */
  | { kind: 'new' | 'off'; replacing: string }

export type OpenLinkDialogProps = { meetingKey: string; question: OpenLinkQuestion }

/* The form that wraps `17a`'s whole dialog keeps the dialog's own spacing between its parts. */
const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/** The votes' hint in `17a`'s dialog, by whether somebody voted already. */
function votesHint(hasVotes: boolean): string {
  let hint = tied`Když tuto volbu zapnete, jména a hlasy uvidí každý, kdo má otevřený odkaz.`
  if (!hasVotes) return hint
  return `${hint} ${tied`Pokud necháte volbu vypnutou, hlasy ostatních uvidíte jen vy. Protože už někdo hlasoval, později je nepůjde zpřístupnit.`}`
}

/**
 * `17a`'s dialog from ⋯ and `17b`'s two red ones. Focus starts on _Zpět_, so Enter on arrival
 * changes nothing; the red ones carry the link they replace or turn off, so a second tab writes
 * nothing.
 */
export function OpenLinkDialog(handle: Handle<OpenLinkDialogProps>) {
  return () => {
    let { meetingKey, question } = handle.props
    let back = routes.meetings.show.href({ key: meetingKey })
    let cancel = (
      <DialogCancel autofocus href={back}>
        Zpět
      </DialogCancel>
    )

    if (question.kind === 'on') {
      return (
        <Dialog maxWidth="460px">
          <form
            action={routes.meetings.sharedOn.href({ key: meetingKey })}
            method="post"
            mix={formStyle}
            {...returnMark(back)}
          >
            <CsrfField />
            <DialogTitle>Zapnout otevřený odkaz?</DialogTitle>
            <DialogBody>
              <DialogText>
                {tied`Bez přihlášení lidé vyplní jméno a e-mail, u každého termínu uvedou, zda mohou, a hlas potvrdí odkazem z e-mailu. Otevřený odkaz pak najdete na stránce schůzky.`}
              </DialogText>
              {question.areVotesVisible ? (
                <Check hint={votesHint(question.hasVotes)} name={FIELDS.areVotesVisible}>
                  Pozvaní vidí, jak hlasovali ostatní
                </Check>
              ) : (
                <DialogText>{tied`Hlasy ostatních vidíte jen vy.`}</DialogText>
              )}
            </DialogBody>
            <DialogActions>
              {cancel}
              <Button size="sm" type="submit">
                Zapnout odkaz
              </Button>
            </DialogActions>
          </form>
        </Dialog>
      )
    }

    let isNew = question.kind === 'new'
    return (
      <Dialog maxWidth="460px">
        <DialogTitle>
          {isNew ? 'Vydat nový otevřený odkaz?' : 'Vypnout otevřený odkaz?'}
        </DialogTitle>
        <DialogBody>
          <DialogText>
            {tied`Dosavadní odkaz hned přestane platit i lidem, kteří ho už mají v konverzaci.`}
          </DialogText>
          <DialogText>
            {tied`Kdo přes něj už hlasoval, zůstává mezi pozvanými. Hlasy, které čekají na potvrzení z e-mailu, se už nezaznamenají.`}
          </DialogText>
        </DialogBody>
        <DialogActionsForm
          action={
            isNew
              ? routes.meetings.sharedNew.href({ key: meetingKey })
              : routes.meetings.sharedOff.href({ key: meetingKey })
          }
          {...returnMark(back)}
        >
          <input name={REPLACING_FIELD} type="hidden" value={String(question.replacing)} />
          {cancel}
          <Button size="sm" tone="danger" type="submit">
            {isNew ? 'Vydat nový odkaz' : 'Vypnout odkaz'}
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}
