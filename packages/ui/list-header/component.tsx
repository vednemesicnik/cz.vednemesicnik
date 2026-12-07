import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-list-header` (cioukqn6): the title and its action on one row. */
const headerStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '16px',
  justifyContent: 'space-between',
  minHeight: '44px',
})

/**
 * The design system's `ListHeader`: the page title of a list (`ListHeaderTitle`) and its one
 * action (`ListHeaderAction`).
 */
export function ListHeader(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <div data-list-header="" mix={headerStyle}>
      {handle.props.children}
    </div>
  )
}
