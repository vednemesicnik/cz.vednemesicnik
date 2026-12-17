import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type ListBoxHeadProps = {
  /** What stands at the head's end, such as a link to where the list is kept. */
  children?: RemixNode
  title: string
}

/* The canvas's `.gbox__head`: the list's name, quieter than the section's heading above it, and
   what stands at the end, which wraps under it on a narrow box. */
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

const titleStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  margin: 0,
})

/** The head of a `ListBox`: an `<h3>` with what stands beside it. */
export function ListBoxHead(handle: Handle<ListBoxHeadProps>) {
  return () => (
    <div mix={headStyle}>
      <h3 mix={titleStyle}>{handle.props.title}</h3>
      {handle.props.children}
    </div>
  )
}
