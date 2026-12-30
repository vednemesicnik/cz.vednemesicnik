import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-phonerow__actions`; its rules on a button are `buttonStyle`'s. */
const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flex: 'none',
  gap: '8px',
  marginInlineStart: 'auto',
})

/**
 * The actions of the row's twin in the `Table`, the same ones under the same names, in the `sm`
 * size: the main one, then the `ActionMenu`. Last in the row, since a control lies over the
 * title's stretched link by coming after it.
 */
export function PhoneRowActions(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <div data-phone-row-actions="" mix={actionsStyle}>
      {handle.props.children}
    </div>
  )
}
