import type { Handle, Props } from 'remix/component'

import { DIALOG_ACTIONS_ATTRIBUTE, dialogActionsStyle } from '../dialog-actions-style.ts'

export type DialogActionsProps = Omit<Props<'div'>, 'class'>

/**
 * The row of a `Dialog`'s buttons, inside a form that wraps the whole dialog. A row that is a
 * form of its own is `DialogActionsForm`. Its attributes reach the `<div>` as they are, a `mix`
 * included.
 */
export function DialogActions(handle: Handle<DialogActionsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return (
      <div
        {...attributes}
        {...{ [DIALOG_ACTIONS_ATTRIBUTE]: '' }}
        mix={[dialogActionsStyle, mix]}
      />
    )
  }
}
