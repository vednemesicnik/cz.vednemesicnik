import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { PageChangeFailureCallout } from '../page-change-failure-callout/component.tsx'

export type DialogBodyProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-dialog__body`: 12 px between its paragraphs, fields and Callouts in
   every dialog (0zgyl1ao). */
const bodyStyle = css({
  color: 'var(--text-secondary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: 'var(--font-size-sm)',
  gap: '12px',
  lineHeight: 1.5,
})

/**
 * The body of a `Dialog`, between its `DialogTitle` and its actions: its Callout, its paragraphs
 * (`DialogText`) and its fields. It starts with the place for the failure of a page change while
 * the dialog stands (`PageChangeFailureCallout`), above the dialog's own Callout, since the page
 * under the dialog is `inert` and could not say it. Its attributes reach the `<div>` as they are, a
 * `mix` included.
 */
export function DialogBody(handle: Handle<DialogBodyProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <div {...attributes} data-dialog-body="" mix={[bodyStyle, mix]}>
        <PageChangeFailureCallout />
        {children}
      </div>
    )
  }
}
