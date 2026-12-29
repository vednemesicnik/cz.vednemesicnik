import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type SelectionBarCountProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-selectionbar__count`. */
const countStyle = css({
  color: 'var(--link-strong)',
  fontWeight: 'var(--font-weight-semibold)',
  whiteSpace: 'nowrap',
})

/** How many rows are picked, _Vybrány 2 faktury_. `SelectionStatus` says it to a screen reader. */
export function SelectionBarCount(handle: Handle<SelectionBarCountProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} mix={[countStyle, mix]} />
  }
}
