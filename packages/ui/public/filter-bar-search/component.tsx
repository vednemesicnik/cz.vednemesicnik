import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type FilterBarSearchProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-filterbar__search`. */
const searchStyle = css({ flex: '1 1 240px', maxWidth: '420px', minWidth: 0 })

/** The room of the `SearchField` in a `FilterBar`: it takes what the filters leave, up to 420 px. */
export function FilterBarSearch(handle: Handle<FilterBarSearchProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} mix={[searchStyle, mix]} />
  }
}
