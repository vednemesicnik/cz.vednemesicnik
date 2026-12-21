import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../routes.ts'

/** Who `17h`'s dialog removes: the address tells a double row apart, the overview shows none. */
export type RemoveInviteeQuestion = {
  email: string
  inviteeId: string
  kind: 'remove'
  /** The name they gave; `null` shows the address alone. */
  name: string | null
}

export type RemoveInviteeDialogProps = { meetingKey: string; question: RemoveInviteeQuestion }

/* `Filip Horák · filip.horak@external.test`, or the address alone, on a line of its own (`17h`). */
const whoStyle = css({ fontWeight: 'var(--font-weight-semibold)', overflowWrap: 'anywhere' })

/**
 * _Odebrat z pozvaných?_ (`17h`; copy `uc6129by`). The title names nobody, so no name has to be
 * declined; focus starts on _Zpět_, so Enter on arrival removes nobody.
 */
export function RemoveInviteeDialog(handle: Handle<RemoveInviteeDialogProps>) {
  return () => {
    let { meetingKey, question } = handle.props
    return (
      <Dialog maxWidth="400px">
        <DialogTitle>Odebrat z pozvaných?</DialogTitle>
        <DialogBody>
          <DialogText>
            <span mix={whoStyle}>
              {question.name === null ? null : `${question.name} · `}
              <EmailAddress email={question.email} />
            </span>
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
          {...returnMark(routes.meetings.show.href({ key: meetingKey }))}
        >
          <DialogCancel autofocus href={routes.meetings.show.href({ key: meetingKey })}>
            Zpět
          </DialogCancel>
          <Button size="sm" tone="danger" type="submit">
            Odebrat
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}
