import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { PICKED_SELECTION } from '../selection-mark.ts'

export type SelectionFiltersProps = Omit<Props<'div'>, 'class'>

/* Hidden, not taken out, so that the row keeps its height. */
const filtersStyle = css({
  gridArea: '1 / 1',
  minWidth: 0,
  [`${PICKED_SELECTION} &`]: { visibility: 'hidden' },
})

/** What stands over the list of a `Selection` until a row is picked: its filters. */
export function SelectionFilters(handle: Handle<SelectionFiltersProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} mix={[filtersStyle, mix]} />
  }
}
