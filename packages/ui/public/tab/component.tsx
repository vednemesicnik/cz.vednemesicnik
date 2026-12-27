import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type TabProps = {
  children?: RemixNode
  href: string
  /** The page being read. */
  isCurrent: boolean
}

/* The design system's `.vdm-tabs__tab`, `--active` by `aria-current`. It stands over the line under
   the tabs, which the current one's own line covers. */
const tabStyle = css({
  borderBottom: '2px solid transparent',
  color: 'var(--text-secondary)',
  marginBottom: '-1px',
  padding: '8px 0 10px',
  textDecoration: 'none',

  '&:hover': { color: 'var(--text-primary)' },
  '&[aria-current="page"]': {
    borderBottomColor: 'var(--primary-hover)',
    color: 'var(--link-strong)',
    fontWeight: 'var(--font-weight-semibold)',
  },
  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/** One page of a `Tabs`. */
export function Tab(handle: Handle<TabProps>) {
  return () => {
    let { children, href, isCurrent } = handle.props
    return (
      <a aria-current={isCurrent ? 'page' : undefined} href={href} mix={tabStyle}>
        {children}
      </a>
    )
  }
}
