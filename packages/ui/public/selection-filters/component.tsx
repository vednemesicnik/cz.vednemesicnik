import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { PICKED_SELECTION } from '../selection-mark.ts'

export type SelectionFiltersProps = Omit<Props<'div'>, 'class'>

/* `!important`, since an app lays its filters out by a `mix` with a `display` of its own, and which
   of two mixes wins is decided by the order the page inserted them in. */
const filtersStyle = css({ [`${PICKED_SELECTION} &`]: { display: 'none !important' } })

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
