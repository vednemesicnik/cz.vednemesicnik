import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-order__text`: nothing is cut, a long name wraps. */
const textStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  minWidth: 0,
  overflowWrap: 'anywhere',
})

/** What an `OrderRow` is: its `OrderRowTitle` and an `OrderRowDetail` under it. */
export function OrderRowText(handle: Handle<{ children?: RemixNode }>) {
  return () => <span mix={textStyle}>{handle.props.children}</span>
}
