import type { Handle, RemixNode } from 'remix/component'

import { DialogActionsForm } from '../dialog-actions-form/component.tsx'
import { Button } from '../public/button/component.tsx'
import { DialogBody } from '../public/dialog-body/component.tsx'
import { DialogCancel } from '../public/dialog-cancel/component.tsx'
import { DialogSubject } from '../public/dialog-subject/component.tsx'
import { DialogTitle } from '../public/dialog-title/component.tsx'
import { Dialog } from '../public/dialog/component.tsx'
import { returnMark } from '../public/page-change-failures.ts'

export type QuestionDialogProps = {
  /**
   * The act and the kind of thing, _Odebrat skupinu_: the title asks it and the red button repeats
   * it. The thing's name belongs to `subject`, since a long one would fill the title.
   */
  act: string
  /** Where the act posts. */
  action: string
  /** The page under the dialog, where _Zpět_ and the act's result lead. */
  backHref: string
  /** What the act does, a `DialogText` for each paragraph. */
  children: RemixNode
  /** What the act is about; the address stands alone while it has no name. */
  subject: { email: string; name: string | null }
}

/**
 * The question before an act in Settings that takes access away or cannot be taken back, at its own
 * address over the page. Focus starts on _Zpět_, so Enter on arrival never does it.
 */
export function QuestionDialog(handle: Handle<QuestionDialogProps>) {
  return () => {
    let { act, action, backHref, children, subject } = handle.props
    return (
      <Dialog maxWidth="360px">
        <DialogTitle>{`${act}?`}</DialogTitle>
        <DialogBody>
          <DialogSubject email={subject.email} name={subject.name} />
          {children}
        </DialogBody>
        <DialogActionsForm action={action} {...returnMark(backHref)}>
          <DialogCancel autofocus href={backHref}>
            Zpět
          </DialogCancel>
          <Button size="sm" tone="danger" type="submit">
            {act}
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}
