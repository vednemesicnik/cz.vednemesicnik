import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the box's own. */
export type ListBoxProps = Omit<Props<'div'>, 'class'>

/*
 * The canvas's `.gbox` and `.box` (Portál's `11a`, `15a`), which the design system has no block
 * for yet: a framed card holding a list, its rows divided by hairlines. It is the container whose
 * width a `LinkRow` reads to put its buttons under its label.
 */
const boxStyle = css({
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  containerType: 'inline-size',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  minWidth: 0,
})

/** A framed list: an optional `ListBoxHead`, then a `LinkList` or `LinkRow`s. */
export function ListBox(handle: Handle<ListBoxProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-list-box="" mix={[boxStyle, mix]} />
  }
}
