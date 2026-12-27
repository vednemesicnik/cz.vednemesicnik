import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-board__head`. */
const headStyle = css({
  alignItems: 'center',
  boxSizing: 'border-box',
  display: 'flex',
  gap: '8px',
  justifyContent: 'space-between',
  minHeight: '44px',
  padding: '6px 8px 6px 12px',
})

/** The head of a `BoardColumn`, which stays in sight while its list scrolls: `BoardColumnTitle`. */
export function BoardColumnHead(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={headStyle}>{handle.props.children}</div>
}
