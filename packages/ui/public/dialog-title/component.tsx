import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { DIALOG_TITLE_LOOK } from '../dialog-look.ts'
import { Dialog } from '../dialog/component.tsx'

const titleStyle = css(DIALOG_TITLE_LOOK)

/** The heading of a `Dialog`, which the dialog is named by. */
export function DialogTitle(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <h2 id={handle.context.get(Dialog).titleId} mix={titleStyle}>
      {handle.props.children}
    </h2>
  )
}
