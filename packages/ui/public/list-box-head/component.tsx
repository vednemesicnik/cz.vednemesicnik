import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type ListBoxHeadProps = {
  /** The `ListBoxTitle`, then what stands at the head's end, such as a link to where the list is kept. */
  children?: RemixNode
}

/* The canvas's `.gbox__head`: the list's name and what stands at the end, which wraps under it on
   a narrow box. */
const headStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: 'var(--font-size-sm)',
  gap: '6px 12px',
  justifyContent: 'space-between',
  padding: '12px 16px',
})

/** The head of a `ListBox`: its `ListBoxTitle` with what stands beside it. */
export function ListBoxHead(handle: Handle<ListBoxHeadProps>) {
  return () => <div mix={headStyle}>{handle.props.children}</div>
}
