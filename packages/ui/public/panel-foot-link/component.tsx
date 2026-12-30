import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type PanelFootLinkProps = {
  /** The page's name. */
  children?: RemixNode
  href: string
  /** Whether the page on screen is the one it leads to. */
  isActive: boolean
}

/* The design system's `.vdm-sidebar__link`, `.vdm-sidebar__row` and `.vdm-sidebar__account--active`
   (`ds/components/bundle.css`), the active state read from `aria-current`: the box, hit area and
   hover of an item, the text in line with the name above it. The rows of the foot stand 2 px
   apart, so its own margin takes back the rest of the foot's 10 px gap. In focus it lies over the
   rows beside it, which stand closer than the ring reaches (`34b`). */
const linkStyle = css({
  borderRadius: 'var(--radius-lg)',
  color: 'var(--text-secondary)',
  fontSize: '13px',
  margin: '0 -8px -8px',
  padding: '7px 8px',
  textDecoration: 'none',
  transition: 'background-color var(--transition-fast), color var(--transition-fast)',

  '&:hover': { backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-primary)' },
  '&:focus-visible': {
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
    position: 'relative',
    zIndex: 1,
  },
  '&[aria-current="page"], &[aria-current="page"]:hover': {
    backgroundColor: 'var(--primary-light)',
    color: 'var(--link-strong)',
    fontWeight: 'var(--font-weight-semibold)',
  },
  '[data-panel][data-menu] &': {
    alignItems: 'center',
    boxSizing: 'border-box',
    display: 'flex',
    minHeight: '44px',
  },
})

/**
 * A page of the signed-in person's own, a row of the panel's foot between `PanelUser` and
 * `PanelSignOut`: under their name and not among the sections, which are everybody's.
 */
export function PanelFootLink(handle: Handle<PanelFootLinkProps>) {
  return () => {
    let { children, href, isActive } = handle.props

    return (
      <a aria-current={isActive ? 'page' : undefined} href={href} mix={linkStyle}>
        {children}
      </a>
    )
  }
}
