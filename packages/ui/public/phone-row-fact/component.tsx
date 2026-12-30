import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-phonerow__fact`: it moves to the next line whole. */
const factStyle = css({ display: 'inline-block' })

/** A label with its value in a `PhoneRowAbout`, on one line however the facts wrap. */
export function PhoneRowFact(handle: Handle<{ children?: RemixNode }>) {
  return () => <span mix={factStyle}>{handle.props.children}</span>
}
