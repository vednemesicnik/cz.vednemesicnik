import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-board__empty`. */
const emptyStyle = css({
  color: 'var(--text-tertiary)',
  fontSize: '13px',
  lineHeight: 1.45,
  margin: 0,
  padding: '2px 12px 14px',
  textWrap: 'pretty',
})

/** What a `BoardColumn` says in place of its `BoardList` when it has no card. */
export function BoardEmpty(handle: Handle<{ children?: RemixNode }>) {
  return () => <p mix={emptyStyle}>{handle.props.children}</p>
}
