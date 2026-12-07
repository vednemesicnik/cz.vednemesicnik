import type { Handle, RemixNode } from 'remix/component'

import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { PageChangeFailureCallout } from '../page-change-failure-callout/component.tsx'

export type PageChangeDialogBodyProps = {
  /** The dialog's Callout, its paragraphs and its fields. */
  children?: RemixNode
}

/**
 * The body of a Publikace dialog at its own address: `DialogBody`, starting with the place for the
 * failure of a page change while the dialog stands (`PageChangeFailureCallout`, `32c`), above the
 * dialog's own Callout, where the dialog's errors stand (`11c`).
 */
export function PageChangeDialogBody(handle: Handle<PageChangeDialogBodyProps>) {
  return () => (
    <DialogBody>
      <PageChangeFailureCallout />
      {handle.props.children}
    </DialogBody>
  )
}
