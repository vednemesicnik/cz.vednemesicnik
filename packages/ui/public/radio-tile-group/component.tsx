import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RadioTileGroupProps = Omit<Props<'div'>, 'class'>

/*
 * The design system's `.vdm-radiogroup--tile`: tiles on a grid, two to a row unless `--vdm-cols`
 * says otherwise, which a caller's `mix` may set for a narrow window.
 */
const groupStyle = css({
  display: 'grid',
  gap: '8px',
  gridTemplateColumns: 'repeat(var(--vdm-cols, 2), minmax(0, 1fr))',
})

/** The grid of `RadioTile`s of one choice, inside a `FieldGroup` that names it. */
export function RadioTileGroup(handle: Handle<RadioTileGroupProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-radio-tile-group="" mix={[groupStyle, mix]} />
  }
}
