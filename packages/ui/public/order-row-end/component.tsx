import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-order__end`. */
const endStyle = css({ alignItems: 'center', display: 'flex' })

/** The end of an `OrderRow`: its `ActionMenu`. */
export function OrderRowEnd(handle: Handle<{ children?: RemixNode }>) {
  return () => <span mix={endStyle}>{handle.props.children}</span>
}
