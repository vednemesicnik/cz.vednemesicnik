import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<ul>` takes but a class, since the look is the list's own. */
export type LinkListProps = Omit<Props<'ul'>, 'class'>

/* The canvas's `.lk` (Portál's `11a`): the links one under another, without a list's marks. */
const listStyle = css({
  display: 'flex',
  flexDirection: 'column',
  listStyle: 'none',
  margin: 0,
  minWidth: 0,
  padding: 0,
})

/** A list of `LinkListItem`s, such as a section's links on an overview. */
export function LinkList(handle: Handle<LinkListProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <ul {...attributes} mix={[listStyle, mix]} />
  }
}
