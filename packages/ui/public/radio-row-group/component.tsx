import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RadioRowGroupProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-radiogroup--row`: the rows one under another, each as wide as the
   group. */
const groupStyle = css({
  display: 'grid',
  gap: '8px',
  gridTemplateColumns: 'minmax(0, 1fr)',
})

/** The column of `RadioRow`s of one choice, inside a `FieldGroup` that names it. */
export function RadioRowGroup(handle: Handle<RadioRowGroupProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-radio-row-group="" mix={[groupStyle, mix]} />
  }
}
