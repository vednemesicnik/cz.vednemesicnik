import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-order__detail`. */
const detailStyle = css({ color: 'var(--text-secondary)', fontSize: '13px' })

/** The line under an `OrderRowTitle`. */
export function OrderRowDetail(handle: Handle<{ children?: RemixNode }>) {
  return () => <span mix={detailStyle}>{handle.props.children}</span>
}
