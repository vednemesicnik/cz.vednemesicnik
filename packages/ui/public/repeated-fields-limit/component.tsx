import type { Handle, Props } from 'remix/component'

import { fieldHintStyle } from '../field-note-style.ts'

export type RepeatedFieldsLimitProps = Omit<Props<'span'>, 'class'>

/** The hint that stands in `RepeatedFields` in place of the button once no item can be added. */
export function RepeatedFieldsLimit(handle: Handle<RepeatedFieldsLimitProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} data-repeated-fields-limit="" mix={[fieldHintStyle, mix]} />
  }
}
