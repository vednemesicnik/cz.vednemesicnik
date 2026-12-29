import type { Handle, Props } from 'remix/component'

export type SelectionProps = Omit<Props<'div'>, 'class'>

/**
 * A list whose rows can be picked: `SelectionFilters`, the `SelectionBar` that takes their place
 * once a `SelectionCheck` in the list is ticked, and the list. The ticks themselves are the state,
 * read by the parts' CSS, so the bar comes and goes with no script. A `SelectionStatus` says the
 * count to a screen reader.
 */
export function Selection(handle: Handle<SelectionProps>) {
  return () => <div {...handle.props} data-selection="" />
}
