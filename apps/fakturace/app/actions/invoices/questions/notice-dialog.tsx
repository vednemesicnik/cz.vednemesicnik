import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import type { Handle, RemixNode } from 'remix/component'

export type NoticeDialogProps = {
  /** The link to where it can be mended, after _Zpět_. */
  action?: RemixNode
  backHref: string
  children?: RemixNode
  title: string
}

/** Why an act cannot be done, in the place of its question. */
export function NoticeDialog(handle: Handle<NoticeDialogProps>) {
  return () => {
    let { action, backHref, children, title } = handle.props
    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{title}</DialogTitle>
        {children === undefined ? null : <DialogBody>{children}</DialogBody>}
        <DialogActions>
          <DialogCancel autofocus href={backHref}>
            Zpět
          </DialogCancel>
          {action}
        </DialogActions>
      </Dialog>
    )
  }
}
