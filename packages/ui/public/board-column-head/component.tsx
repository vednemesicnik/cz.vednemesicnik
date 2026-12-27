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

  /* `.vdm-board__drop` where the card lands first, over what the column holds, which stays put. */
  '[data-lands-first] > &': { position: 'relative' },
  '[data-lands-first] > &::after': {
    borderRadius: '1px',
    borderTop: '2px solid var(--primary)',
    bottom: 0,
    content: '""',
    insetInline: '10px',
    position: 'absolute',
  },
})

/**
 * The head of a `BoardColumn`, which stays in sight while its list scrolls: `BoardColumnTitle`, then
 * a `BoardColumnTool` where the column has one.
 */
export function BoardColumnHead(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={headStyle}>{handle.props.children}</div>
}
