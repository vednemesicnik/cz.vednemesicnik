import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { DialogActionsForm } from '../dialog-actions-form/component.tsx'
import { Button } from '../public/button/component.tsx'
import { DialogBody } from '../public/dialog-body/component.tsx'
import { DialogCancel } from '../public/dialog-cancel/component.tsx'
import { DialogText } from '../public/dialog-text/component.tsx'
import { DialogTitle } from '../public/dialog-title/component.tsx'
import { Dialog } from '../public/dialog/component.tsx'
import { EmailAddress } from '../public/email-address/component.tsx'
import { returnMark } from '../public/page-change-failures.ts'
import { tied } from '../public/typography.ts'

export type AdministratorRemovalDialogProps = {
  /** Where _Odebrat_ posts. */
  action: string
  /** Settings, where _Zpět_ and the removal's result lead. */
  backHref: string
  /** The name Google gave; `null` for one who has not signed in. */
  displayName: string | null
  email: string
  /** What the account may still do in the app, the sentences after the one every app says. */
  whatStays: string
}

/* Who is removed, the name over the address, in the ink of the dialog's title. */
const nameStyle = css({
  color: 'var(--text-primary)',
  display: 'block',
  fontWeight: 'var(--font-weight-semibold)',
})

const addressStyle = css({ display: 'block' })

/**
 * The question before an administrator is removed, at its own address over Settings. Focus starts
 * on _Zpět_, so Enter on arrival never removes anybody.
 */
export function AdministratorRemovalDialog(handle: Handle<AdministratorRemovalDialogProps>) {
  return () => {
    let { action, backHref, displayName, email, whatStays } = handle.props
    return (
      <Dialog maxWidth="360px">
        <DialogTitle>Odebrat správce?</DialogTitle>
        <DialogBody>
          <DialogText>
            <strong mix={nameStyle}>{displayName ?? <EmailAddress email={email} />}</strong>
            {displayName === null ? null : <EmailAddress email={email} mix={addressStyle} />}
          </DialogText>
          <DialogText>{tied`Účet hned přijde o možnost měnit Nastavení. ${whatStays}`}</DialogText>
        </DialogBody>
        <DialogActionsForm action={action} {...returnMark(backHref)}>
          <DialogCancel autofocus href={backHref}>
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
