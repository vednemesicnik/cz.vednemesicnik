import type { Handle } from 'remix/component'

import { DialogText } from '../public/dialog-text/component.tsx'
import { tied } from '../public/typography.ts'
import { QuestionDialog } from '../question-dialog/component.tsx'

export type AdministratorRemovalDialogProps = {
  /** Where the removal posts. */
  action: string
  /** Settings, where _Zpět_ and the removal's result lead. */
  backHref: string
  /** The name Google gave; `null` for one who has not signed in. */
  displayName: string | null
  email: string
  /** What the account may still do in the app, the sentences after the one every app says. */
  whatStays: string
}

/** The question before an administrator is removed, at its own address over Settings. */
export function AdministratorRemovalDialog(handle: Handle<AdministratorRemovalDialogProps>) {
  return () => {
    let { action, backHref, displayName, email, whatStays } = handle.props
    return (
      <QuestionDialog
        act="Odebrat správce"
        action={action}
        backHref={backHref}
        subject={{ email, name: displayName }}
      >
        <DialogText>{tied`Účet hned přijde o možnost měnit Nastavení. ${whatStays}`}</DialogText>
      </QuestionDialog>
    )
  }
}
