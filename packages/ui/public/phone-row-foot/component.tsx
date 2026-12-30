import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-phonerow__foot`: actions that leave the words less than 140 px go to a
   line of their own. */
const footStyle = css({
  alignItems: 'flex-end',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px 12px',
})

/** What stands under the first line of a `PhoneRow`: its `PhoneRowAbout` and `PhoneRowActions`. */
export function PhoneRowFoot(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={footStyle}>{handle.props.children}</div>
}
