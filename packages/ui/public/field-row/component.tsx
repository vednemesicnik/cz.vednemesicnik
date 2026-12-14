import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type FieldRowProps = Omit<Props<'div'>, 'class'>

const rowStyle = css({
  columnGap: '8px',
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 380px) auto',
  rowGap: '6px',
})

/**
 * A form of one field with its submit beside it, as the adding under an access list: a `Field` with
 * a hint and the submit in `FieldRowEnd`, level with the control whatever stands under it.
 */
export function FieldRow(handle: Handle<FieldRowProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-field-row="" mix={[rowStyle, mix]} />
  }
}
