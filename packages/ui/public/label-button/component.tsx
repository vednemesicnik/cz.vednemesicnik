import type { Handle, Props } from 'remix/component'

import { type ButtonLook, buttonClass } from '../button-class.ts'

export type LabelButtonProps = Omit<Props<'span'>, 'class'> & Omit<ButtonLook, 'isFullWidth'>

/**
 * The design system's `Button` drawn on the face of a `<label>` whose control is hidden, such as
 * a file chooser in a drop zone: pressing the label opens the control. It is a `<span>`, never
 * a control of its own, since a `<button>` inside the label would take the press itself.
 */
export function LabelButton(handle: Handle<LabelButtonProps>) {
  return () => {
    let { size, tone, variant, ...attributes } = handle.props
    return <span {...attributes} class={buttonClass({ size, tone, variant })} />
  }
}
