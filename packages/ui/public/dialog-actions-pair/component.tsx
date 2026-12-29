import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type DialogActionsPairProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-dialog__pair`. */
const pairStyle = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
  justifyContent: 'flex-end',
  marginInlineStart: 'auto',
})

/**
 * The way out of a dialog and its main action, kept together at the end of a `DialogActions` that
 * starts with a `DialogActionsAside`: where the three do not fit, the pair goes under the third
 * button. A dialog of two buttons needs no pair. Its attributes reach the `<div>`, a `mix`
 * included.
 */
export function DialogActionsPair(handle: Handle<DialogActionsPairProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-dialog-actions-pair="" mix={[pairStyle, mix]} />
  }
}
