import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { NewTabMark } from '../new-tab-mark/component.tsx'
import { PHONE } from '../page-column.ts'

export type PageFootProps = {
  /** The manual, or the anchor of the one chapter the page's reader has in it. */
  href: string
}

/* The design system's `.vdm-pagefoot` (`ds/components/bundle.css`, `30b`): the last child of a
   column at least the window's height, so `margin-top: auto` stands it on the window's bottom
   edge on a short page and after the content on a long one, never pinned over it. The hairline
   and the padding are the brand head's, its counterpart at the top. */
const footStyle = css({
  borderTop: '1px solid var(--border)',
  boxSizing: 'border-box',
  display: 'flex',
  fontFamily: 'var(--font-family)',
  fontSize: '13px',
  justifyContent: 'center',
  lineHeight: 1.5,
  marginTop: 'auto',
  padding: '4px 32px 8px',
  [PHONE]: { padding: '4px 20px 8px' },
})

/* `.vdm-pagefoot__link`: a 44 px tap target. The line's own gap spaces the new-tab icon, so the
   mark's margin goes. */
const linkStyle = css({
  alignItems: 'center',
  borderRadius: 'var(--radius-lg)',
  color: 'var(--text-secondary)',
  display: 'inline-flex',
  gap: '4px',
  minHeight: '44px',
  padding: '0 8px',
  textDecoration: 'none',
  transition: 'background-color var(--transition-fast), color var(--transition-fast)',

  '&:hover': { backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-primary)' },
  '& svg': { flex: 'none', marginLeft: 0 },
})

/**
 * The last row of a page without the panel whose reader has a chapter in the manual (`30b`):
 * _Manuál_ in a new tab, so what the page holds stays filled in. `CardPage` and `FootedPage` draw
 * it as their last child.
 */
export function PageFoot(handle: Handle<PageFootProps>) {
  return () => (
    <footer data-page-foot="" mix={footStyle}>
      <a href={handle.props.href} mix={linkStyle} rel="noopener" target="_blank">
        Manuál
        <NewTabMark />
      </a>
    </footer>
  )
}
