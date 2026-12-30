import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { tied } from '../typography.ts'

export type TableRowTitleProps = {
  /** The second line under the title, _založeno 3. 11. 2026_, or more, each a block of its own. */
  sub?: RemixNode
  title: RemixNode
} & (
  | {
      href: string
      /** Focus lands on the title when the page arrives after a change of this row (`16y`). */
      isFocused?: boolean
      /** The title opens something outside the app, an article's Doc, in a new tab (`12a`). */
      isNewTab?: boolean
    }
  | {
      /** A row with nothing to open, a background job (`14d`): the title in the link's weight. */
      href?: undefined
      isFocused?: undefined
      isNewTab?: undefined
    }
)

/* The design system's `.vdm-row__title`, `__link` and `__sub`. */
const cellStyle = css({ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 })

/* As wide as its text, so the ring marks the name and not the empty column beside it (`16y`). */
const linkStyle = css({
  color: 'inherit',
  fontWeight: 'var(--font-weight-medium)',
  overflowWrap: 'anywhere',
  textDecoration: 'none',
  width: 'fit-content',

  '&:hover': {
    color: 'var(--link-strong)',
    textDecoration: 'underline',
    textUnderlineOffset: '2px',
  },
  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

const plainStyle = css({ fontWeight: 'var(--font-weight-medium)' })

const subStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

/**
 * The design system's `TableRowTitle`: the whole title is one link, to a detail or a Doc, or plain
 * text in the link's weight where the row opens nothing.
 */
export function TableRowTitle(handle: Handle<TableRowTitleProps>) {
  return () => {
    let { href, isFocused, isNewTab = false, sub, title } = handle.props
    return (
      <div mix={cellStyle} role="cell">
        {href === undefined ? (
          <span mix={plainStyle}>{title}</span>
        ) : isNewTab ? (
          <a
            autofocus={isFocused === true ? true : undefined}
            href={href}
            mix={linkStyle}
            rel="noopener"
            target="_blank"
          >
            {title}
            <span class="vdm-sr-only">{tied` (otevře se v nové záložce)`}</span>
          </a>
        ) : (
          <a autofocus={isFocused === true ? true : undefined} href={href} mix={linkStyle}>
            {title}
          </a>
        )}
        {sub === undefined ? null : <span mix={subStyle}>{sub}</span>}
      </div>
    )
  }
}
