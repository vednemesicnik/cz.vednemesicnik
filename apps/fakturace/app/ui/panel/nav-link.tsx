import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { focusRing } from '../public/focus.ts'
import { NAV_LINK_BLEED } from './geometry.ts'

/*
 * No `:active` here or on the sign-out link, deliberately. What answers the press is the
 * page redrawing under a new current item — and, for the way out, the dialog appearing at
 * once. If that ever gained a delay, the fix is to open the dialog sooner, not to paint a
 * pressed state over the wait.
 */
const navLinkStyle = css({
  borderRadius: '8px',
  color: 'var(--color-ink-soft)',
  display: 'block',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-sm)',
  padding: `6px ${NAV_LINK_BLEED}px`,
  textDecoration: 'none',

  '&:hover': {
    background: 'var(--color-hover-quiet)',
    color: 'var(--color-text)',
  },

  ...focusRing,

  '&[aria-current="page"]': {
    background: 'var(--color-accent-100)',
    color: 'var(--color-accent-800)',
    fontWeight: 600,
  },
})

export type NavLinkProps = {
  children?: RemixNode
  current: boolean
  href: string
}

/*
 * These read as tabs but are page links, so they are anchors: middle-click and
 * "open in new tab" work, and the current page survives a reload. `remix/component` does
 * ship a Tabs component, but it switches locally-held panels — the wrong tool for
 * navigating between server-rendered pages.
 */
export function NavLink(handle: Handle<NavLinkProps>) {
  return () => {
    let { children, current, href } = handle.props

    return (
      <a aria-current={current ? 'page' : undefined} href={href} mix={navLinkStyle}>
        {children}
      </a>
    )
  }
}
