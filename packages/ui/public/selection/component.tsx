import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type SelectionProps = Omit<Props<'div'>, 'class'>

/* A grid, so that the filters and the bar share its first row, which stays as tall as the taller
   of them: the list under it does not move when a row is picked, however the two wrap. */
const selectionStyle = css({ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' })

/**
 * A list whose rows can be picked: `SelectionFilters`, the `SelectionBar` that takes their place
 * once a `SelectionCheck` in the list is ticked, and the list. The ticks themselves are the state,
 * read by the parts' CSS, so the bar comes and goes with no script. A `SelectionStatus` says the
 * count to a screen reader. The form around the bar is `display: contents`, so that the bar is an
 * item of the grid.
 */
export function Selection(handle: Handle<SelectionProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-selection="" mix={[selectionStyle, mix]} />
  }
}
