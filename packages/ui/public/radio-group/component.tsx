import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RadioGroupProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-radiogroup`. */
const groupStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '12px 24px' })

/** The line of `Radio`s of one choice, inside a `FieldGroup` that names it. */
export function RadioGroup(handle: Handle<RadioGroupProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-radio-group="" mix={[groupStyle, mix]} />
  }
}
