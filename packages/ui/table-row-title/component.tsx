import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { tied } from '../public/typography.ts'

export type TableRowTitleProps = {
  href: string
  /** The title opens something outside the app, an article's Doc, in a new tab (`12a`). */
  isNewTab?: boolean
  /** The second line under the title: _založeno 3. 11. 2026_. */
  sub?: string
  title: string
}

/* The design system's `.vdm-row__title`, `__link` and `__sub`. */
const cellStyle = css({ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 })

const linkStyle = css({
  color: 'inherit',
  fontWeight: 'var(--font-weight-medium)',
  textDecoration: 'none',

  '&:hover': {
    color: 'var(--link-strong)',
    textDecoration: 'underline',
    textUnderlineOffset: '2px',
  },
})

const subStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

/** The design system's `TableRowTitle`: the whole title is one link, to a detail or a Doc. */
export function TableRowTitle(handle: Handle<TableRowTitleProps>) {
  return () => {
    let { href, isNewTab = false, sub, title } = handle.props
    return (
      <div mix={cellStyle} role="cell">
        {isNewTab ? (
          <a href={href} mix={linkStyle} rel="noopener" target="_blank">
            {title}
            <span class="vdm-sr-only">{tied` (otevře se v nové záložce)`}</span>
          </a>
        ) : (
          <a href={href} mix={linkStyle}>
            {title}
          </a>
        )}
        {sub === undefined ? null : <span mix={subStyle}>{sub}</span>}
      </div>
    )
  }
}
