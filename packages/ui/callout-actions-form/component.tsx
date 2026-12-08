import type { Handle, Props } from 'remix/component'

import { CsrfField } from '../csrf-field/component.tsx'
import { CALLOUT_ACTIONS_ATTRIBUTE, calloutActionsStyle } from '../public/callout-actions-style.ts'

export type CalloutActionsFormProps = Omit<Props<'form'>, 'class' | 'method'> & {
  /** Where the callout's write posts. */
  action: string
}

/**
 * The row of a `Callout`'s buttons as a form of its own, posting to `action` with its
 * `CsrfField`: the hidden fields and the buttons go between its tags. A row that only links or
 * sits in a form already is `CalloutActions`. Its other attributes reach the `<form>` as they
 * are, a `mix` included.
 */
export function CalloutActionsForm(handle: Handle<CalloutActionsFormProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <form
        {...attributes}
        {...{ [CALLOUT_ACTIONS_ATTRIBUTE]: '' }}
        method="post"
        mix={[calloutActionsStyle, mix]}
      >
        <CsrfField />
        {children}
      </form>
    )
  }
}
