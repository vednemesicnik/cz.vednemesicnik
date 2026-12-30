import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-phonerow__head`. */
const headStyle = css({
  alignItems: 'baseline',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: '15px',
  fontWeight: 'var(--font-weight-semibold)',
  gap: '0 12px',
  lineHeight: 1.4,
  '[data-phone-row][data-muted] > &': { color: 'var(--text-tertiary)' },
})

/** The first line of a `PhoneRow`: its `PhoneRowTitle` and, where it has one, its `PhoneRowValue`. */
export function PhoneRowHead(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={headStyle}>{handle.props.children}</div>
}
