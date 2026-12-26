import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type ListHeaderProps = {
  children?: RemixNode
  /** For an action too wide to stand beside the title on a phone, which then goes under it. */
  isWrapping?: boolean
}

/* The design system's `.vdm-list-header` (cioukqn6): the title and its action on one row, and with
   `--wrap` the action under the title where the two do not fit beside each other. */
const headerStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '16px',
  justifyContent: 'space-between',
  minHeight: '44px',
  '&[data-wraps]': { flexWrap: 'wrap', rowGap: '12px' },
})

/**
 * The design system's `ListHeader`: the page title of a list (`PageTitle`) and its one
 * action (`ListHeaderAction`).
 */
export function ListHeader(handle: Handle<ListHeaderProps>) {
  return () => {
    let { children, isWrapping = false } = handle.props
    return (
      <div data-list-header="" data-wraps={isWrapping ? '' : undefined} mix={headerStyle}>
        {children}
      </div>
    )
  }
}
