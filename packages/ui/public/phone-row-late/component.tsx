import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-phonerow__late`. */
const lateStyle = css({
  color: 'var(--state-problem-text)',
  fontWeight: 'var(--font-weight-semibold)',
})

/**
 * A term that has passed, in a `PhoneRowAbout`. The words have to say so too, since the ink alone
 * tells not everybody.
 */
export function PhoneRowLate(handle: Handle<{ children?: RemixNode }>) {
  return () => <span mix={lateStyle}>{handle.props.children}</span>
}
