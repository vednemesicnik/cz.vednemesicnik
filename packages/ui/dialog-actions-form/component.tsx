import type { Handle, Props } from 'remix/component'

import { CsrfField } from '../csrf-field/component.tsx'
import { DIALOG_ACTIONS_ATTRIBUTE, dialogActionsStyle } from '../public/dialog-actions-style.ts'

export type DialogActionsFormProps = Omit<Props<'form'>, 'class' | 'method'> & {
  /** Where the dialog's write posts. */
  action: string
}

/**
 * The row of a `Dialog`'s buttons as a form of its own, posting to `action` with its `CsrfField`:
 * the hidden fields and the buttons go between its tags. A row inside a form that wraps the whole
 * dialog is `DialogActions`. Its other attributes reach the `<form>` as they are, such as
 * `returnMark`'s or a `mix`.
 */
export function DialogActionsForm(handle: Handle<DialogActionsFormProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <form
        {...attributes}
        {...{ [DIALOG_ACTIONS_ATTRIBUTE]: '' }}
        method="post"
        mix={[dialogActionsStyle, mix]}
      >
        <CsrfField />
        {children}
      </form>
    )
  }
}
