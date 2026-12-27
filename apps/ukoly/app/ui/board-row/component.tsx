import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

export type BoardRowProps = {
  /** The line under the name. */
  detail?: string
  href: string
  name: string
}

const itemStyle = css({
  borderBottom: '1px solid var(--border)',
  '&:last-child': { borderBottom: 0 },
})

/* The whole row is the link, with nothing else to press inside it. */
const rowStyle = css({
  color: 'inherit',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '6px',
  padding: '16px 20px',
  textDecoration: 'none',

  '&:hover [data-board-name]': { textDecoration: 'underline' },
  '&:focus-visible': {
    borderRadius: 'var(--radius-lg)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  [PHONE]: { padding: '14px 16px' },
})

const nameStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.4,
  overflowWrap: 'anywhere',
  [PHONE]: { fontSize: '15px' },
})

const detailStyle = css({ color: 'var(--text-secondary)', fontSize: '13px', lineHeight: 1.5 })

/** One board of the overview (`10d`), in a `LinkList`. */
export function BoardRow(handle: Handle<BoardRowProps>) {
  return () => {
    let { detail, href, name } = handle.props
    return (
      <li mix={itemStyle}>
        <a href={href} mix={rowStyle}>
          <span data-board-name="" mix={nameStyle}>
            {name}
          </span>
          {detail === undefined ? null : <span mix={detailStyle}>{detail}</span>}
        </a>
      </li>
    )
  }
}
