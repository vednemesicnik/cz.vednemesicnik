import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<a>` takes but a class, since the look is the tab's own, and a role. */
export type TabProps = Omit<Props<'a'>, 'aria-current' | 'class' | 'role'> & {
  href: string
  /** The page being read. */
  isCurrent: boolean
}

/* The design system's `.vdm-tabs__tab`, `--active` by `aria-current`. It stands over the line under
   the tabs, which the current one's own line covers. The focus ring is the package's own. */
const tabStyle = css({
  borderBottom: '2px solid transparent',
  color: 'var(--text-secondary)',
  marginBottom: '-1px',
  padding: '8px 0 10px',
  textDecoration: 'none',

  /* Forced colours would draw the transparent line, and every tab would look like the current one. */
  '@media (forced-colors: active)': { borderBottomColor: 'Canvas' },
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
    let { isCurrent, mix, ...attributes } = handle.props
    return <a {...attributes} aria-current={isCurrent ? 'page' : undefined} mix={[tabStyle, mix]} />
  }
}
