import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RepeatedFieldsProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-repeat`, with `__add` as the button that stands straight in it. */
const listStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '16px',
  minWidth: 0,
  '& > button': { alignSelf: 'flex-start' },
})

/**
 * The same field several times over in a form not sent yet: account numbers, authors. Each item
 * is a `Field` whose `FieldLabel` stands in a `RepeatedFieldHead`, or a `RepeatedFieldsCard` when
 * it holds more fields; the last child is the `Button` that adds one, or `RepeatedFieldsLimit`
 * once there can be no more.
 *
 * Whoever adds and removes moves the focus: into the new item, and after a removal into the item
 * that took its place, else into the last one.
 */
export function RepeatedFields(handle: Handle<RepeatedFieldsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-repeated-fields="" mix={[listStyle, mix]} />
  }
}
