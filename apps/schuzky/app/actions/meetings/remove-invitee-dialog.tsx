import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../routes.ts'

/** Who `17h`'s dialog removes: the address tells a double row apart, the overview shows none. */
export type RemoveInviteeQuestion = {
  email: string
  inviteeId: number
  kind: 'remove'
  /** The name they gave; `null` shows the address alone. */
  name: string | null
}

export type RemoveInviteeDialogProps = { meetingKey: string; question: RemoveInviteeQuestion }

/* The name and the address on a line of their own; a long address breaks anywhere (`17h`). */
const whoStyle = css({ fontWeight: 'var(--font-weight-semibold)', overflowWrap: 'anywhere' })

/** `Filip Horák · filip.horak@external.test`, or the address alone. */
export function removedWho(question: Pick<RemoveInviteeQuestion, 'email' | 'name'>): string {
  return question.name === null ? question.email : `${question.name} · ${question.email}`
}

/**
 * _Odebrat z pozvaných?_ (`17h`; copy `uc6129by`). The title names nobody, so no name has to be
 * declined; focus starts on _Zrušit_, so Enter on arrival removes nobody.
 */
export function RemoveInviteeDialog(handle: Handle<RemoveInviteeDialogProps>) {
  return () => {
    let { meetingKey, question } = handle.props
    return (
      <Dialog maxWidth="400px">
        <DialogTitle>Odebrat z pozvaných?</DialogTitle>
        <DialogBody>
          <DialogText>
            <span mix={whoStyle}>{removedWho(question)}</span>
          </DialogText>
          <DialogText>
            {tied`Po odebrání se smaže i případný hlas. Na tuto adresu už nepůjdou připomínky ani pozvánka do kalendáře.`}
          </DialogText>
        </DialogBody>
        <DialogActionsForm
          action={routes.meetings.removeInvitee.href({
            id: String(question.inviteeId),
            key: meetingKey,
          })}
        >
          <DialogCancel autofocus href={routes.meetings.show.href({ key: meetingKey })}>
            Zrušit
          </DialogCancel>
          <Button size="sm" tone="danger" type="submit">
            Odebrat
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}
