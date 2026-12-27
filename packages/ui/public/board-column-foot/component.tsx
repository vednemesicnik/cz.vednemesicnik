import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-board__foot`. */
const footStyle = css({
  borderTop: '1px solid var(--border)',
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.45,
  padding: '10px 12px',
})

/**
 * A line that ends a `BoardColumn`, in sight under its scrolling `BoardList` or under its
 * `BoardEmpty`, such as where its older cards are.
 */
export function BoardColumnFoot(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={footStyle}>{handle.props.children}</div>
}
