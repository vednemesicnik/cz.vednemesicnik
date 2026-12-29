import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { PICKED_SELECTION } from '../selection-mark.ts'

export type SelectionFiltersProps = Omit<Props<'div'>, 'class'>

const filtersStyle = css({ [`${PICKED_SELECTION} &`]: { display: 'none' } })

/**
 * What stands over the list of a `Selection` until a row is picked: its filters. The bar that takes
 * their place is 42 px high, as one row of filters is, so the list does not move.
 */
export function SelectionFilters(handle: Handle<SelectionFiltersProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} mix={[filtersStyle, mix]} />
  }
}
