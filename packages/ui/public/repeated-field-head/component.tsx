import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RepeatedFieldHeadProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-repeat__head`. Its height is the button's, so an item without one
   stands as tall as the others. */
const headStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '8px',
  justifyContent: 'space-between',
  minHeight: '32px',
  '& > :first-child': { minWidth: 0, overflowWrap: 'anywhere' },
  '& > button': { flex: 'none' },
})

/**
 * The first line of an item of `RepeatedFields`: its numbered label, then the `Button` that
 * removes it (`ghost`, `sm`), so the input under them keeps the whole width.
 */
export function RepeatedFieldHead(handle: Handle<RepeatedFieldHeadProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-repeated-field-head="" mix={[headStyle, mix]} />
  }
}
