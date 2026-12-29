import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type DialogActionsAsideProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-dialog__aside`: the words of a ghost button of the small size start
   level with the dialog's title, its padding and border taken back. */
const asideStyle = css({ marginInline: '-16px auto' })

/**
 * The third button of a dialog, alone at the start of its `DialogActions`, a small `ghost` one with
 * no tone; the way out and the main action stand after it in a `DialogActionsPair`. A dialog has
 * one only where leaving a form may also save it (_Zahodit změny_), or where it edits a record that
 * it can also remove and the removal can be taken back (_Odebrat platbu_). Focus starts on the way
 * out, never here. Its attributes reach the `<div>`, a `mix` included.
 */
export function DialogActionsAside(handle: Handle<DialogActionsAsideProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-dialog-actions-aside="" mix={[asideStyle, mix]} />
  }
}
