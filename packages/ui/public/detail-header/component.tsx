import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/*
 * The design system's `.vdm-detail-header`: the row never wraps, so the state stands in the same
 * place whatever the length of the title. The title and the `StatusTag` place themselves in it.
 */
const headerStyle = css({ alignItems: 'flex-start', display: 'flex', gap: '16px' })

/** One record's `PageTitle` and its `StatusTag` on one row, at every width. */
export function DetailHeader(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <div data-detail-header="" mix={headerStyle}>
      {handle.props.children}
    </div>
  )
}
