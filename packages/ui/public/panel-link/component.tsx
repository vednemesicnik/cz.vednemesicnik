import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { NewTabMark } from '../new-tab-mark/component.tsx'

export type PanelLinkProps = {
  /** What the row says. */
  children?: RemixNode
  /** A page outside the app's screens, such as its manual. */
  href: string
}

/* The design system's `.vdm-sidebar__link` and `.vdm-sidebar__row` (`ds/components/bundle.css`):
   the box, hit area and hover of an item, the text in line with the name above it, two rows 2 px
   apart. The line's own gap spaces the new-tab icon, so the mark's margin goes. */
const linkStyle = css({
  alignItems: 'center',
  borderRadius: 'var(--radius-lg)',
  color: 'var(--text-secondary)',
  display: 'flex',
  fontSize: '13px',
  gap: '4px',
  margin: '0 -8px',
  padding: '7px 8px',
  textDecoration: 'none',
  transition: 'background-color var(--transition-fast), color var(--transition-fast)',

  '&:hover': { backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-primary)' },
  '& svg': { flex: 'none', marginLeft: 0 },
  '[data-panel-row] + &': { marginTop: '-8px' },
  '[data-panel][data-menu] &': { boxSizing: 'border-box', minHeight: '44px' },
})

/**
 * A row of the panel's foot that opens a page beside the app's screens in a new tab, above
 * `PanelSignOut`: not an item of the navigation, which lists the app's own sections.
 */
export function PanelLink(handle: Handle<PanelLinkProps>) {
  return () => (
    <a data-panel-row="" href={handle.props.href} mix={linkStyle} rel="noopener" target="_blank">
      {handle.props.children}
      <NewTabMark />
    </a>
  )
}
