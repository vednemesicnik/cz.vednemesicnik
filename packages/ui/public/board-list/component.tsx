import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-board__list`. */
const listStyle = css({
  display: 'flex',
  flex: '1 1 auto',
  flexDirection: 'column',
  gap: '8px',
  listStyle: 'none',
  margin: 0,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehaviorY: 'contain',
  padding: '0 8px 8px',
})

/** The cards of a `BoardColumn` in their order, one `<li>` each, scrolling in the column. */
export function BoardList(handle: Handle<{ children?: RemixNode }>) {
  return () => <ol mix={listStyle}>{handle.props.children}</ol>
}
