import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-phonerow__value`. */
const valueStyle = css({
  flex: 'none',
  fontVariantNumeric: 'tabular-nums',
  marginInlineStart: 'auto',
  whiteSpace: 'nowrap',
  '[data-phone-row][data-muted] &': { textDecoration: 'line-through' },
})

/** The amount of a `PhoneRow`, at its right edge, so amounts read under one another. */
export function PhoneRowValue(handle: Handle<{ children?: RemixNode }>) {
  return () => <span mix={valueStyle}>{handle.props.children}</span>
}
