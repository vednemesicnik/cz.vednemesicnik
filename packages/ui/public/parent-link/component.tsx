import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { PARENT_LINK_ATTRIBUTE } from '../parent-link-attribute.ts'

export type ParentLinkProps = {
  /** The name of the page one level up, _Žádosti_. */
  children?: RemixNode
  href: string
}

/* The design system's `.vdm-parentlink` (`ds/components/bundle.css`). The negative margin pulls the
   44 px tap area back into the line, so the link takes no more room than its text. */
const parentLinkStyle = css({
  alignItems: 'center',
  alignSelf: 'flex-start',
  boxSizing: 'border-box',
  color: 'var(--link-strong)',
  display: 'inline-flex',
  fontFamily: 'var(--font-family)',
  fontSize: '15px',
  fontWeight: 'var(--font-weight-medium)',
  gap: '0.25em',
  margin: '-10px 0',
  minHeight: '44px',
  textDecoration: 'none',

  '& > :last-child': { textDecoration: 'underline', textUnderlineOffset: '2px' },
  '&:hover > :last-child': { textDecorationThickness: '2px' },
  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/**
 * The design system's `ParentLink`: the way one level up, above a page's title. The `‹` stays
 * outside the underline, which runs under the name only. Whoever came from that page finds it where
 * they left it (`ParentReturn`).
 */
export function ParentLink(handle: Handle<ParentLinkProps>) {
  return () => (
    <a href={handle.props.href} mix={parentLinkStyle} {...{ [PARENT_LINK_ATTRIBUTE]: '' }}>
      <span aria-hidden="true">‹</span>
      <span>{handle.props.children}</span>
    </a>
  )
}
