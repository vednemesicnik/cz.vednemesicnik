import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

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
 * (`DialogText`) and its fields. Its attributes reach the `<div>` as they are, a `mix` included.
 */
export function DialogBody(handle: Handle<DialogBodyProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-dialog-body="" mix={[bodyStyle, mix]} />
  }
}
