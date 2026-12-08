import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { Dialog } from '../dialog/component.tsx'

/* The design system's `.vdm-dialog__title`. */
const titleStyle = css({
  fontSize: '18px',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.35,
  margin: 0,
  textWrap: 'pretty',
})

/** The heading of a `Dialog`, which the dialog is named by. */
export function DialogTitle(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <h2 id={handle.context.get(Dialog).titleId} mix={titleStyle}>
      {handle.props.children}
    </h2>
  )
}
