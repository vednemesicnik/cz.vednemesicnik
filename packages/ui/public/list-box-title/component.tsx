import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type ListBoxTitleProps = {
  children?: RemixNode
}

/* The canvas's `.gbox__head h3`: the list's name, quieter than the section's heading above it. */
const titleStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  margin: 0,
})

/** The name of a `ListBox`, an `<h3>` in its `ListBoxHead`. */
export function ListBoxTitle(handle: Handle<ListBoxTitleProps>) {
  return () => <h3 mix={titleStyle}>{handle.props.children}</h3>
}
