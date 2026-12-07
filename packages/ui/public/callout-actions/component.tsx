import type { Handle, Props } from 'remix/component'

import { CALLOUT_ACTIONS_ATTRIBUTE, calloutActionsStyle } from '../callout-actions-style.ts'

export type CalloutActionsProps = Omit<Props<'div'>, 'class'>

/**
 * The row of a `Callout`'s buttons and links. A row that is a form of its own is
 * `CalloutActionsForm`; an island that posts with a token of its own puts this row inside its
 * form. Its attributes reach the `<div>` as they are, a `mix` included.
 */
export function CalloutActions(handle: Handle<CalloutActionsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return (
      <div
        {...attributes}
        {...{ [CALLOUT_ACTIONS_ATTRIBUTE]: '' }}
        mix={[calloutActionsStyle, mix]}
      />
    )
  }
}
