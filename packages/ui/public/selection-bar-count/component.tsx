import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type SelectionBarCountProps = Omit<Props<'span'>, 'class' | 'role'>

/* The design system's `.vdm-selectionbar__count`. */
const countStyle = css({
  color: 'var(--link-strong)',
  fontWeight: 'var(--font-weight-semibold)',
  whiteSpace: 'nowrap',
})

/** How many rows are picked, _Vybrány 2 faktury_, said by a screen reader as it changes. */
export function SelectionBarCount(handle: Handle<SelectionBarCountProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} mix={[countStyle, mix]} role="status" />
  }
}
