import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type FilterBarProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-filterbar`. Positioned, since the panels of its menus hang from it. */
const barStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  minWidth: 0,
  position: 'relative',
})

/**
 * What a list is narrowed with, in one row that wraps: a search in a `FilterBarSearch`, a
 * `StateFilter` and the `FilterMenu`s. A menu that stands alone has a bar of its own, which keeps its
 * panel from running off a phone.
 */
export function FilterBar(handle: Handle<FilterBarProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-filter-bar="" mix={[barStyle, mix]} />
  }
}
