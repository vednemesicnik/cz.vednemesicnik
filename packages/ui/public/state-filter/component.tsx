import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { WAITING_INK } from '../waiting-ink.ts'

export type StateFilterItem = {
  count: number
  /** The count waits on whoever reads it, in the design system's ink for that (`!`). */
  isWaiting?: boolean
  href: string
  isActive: boolean
  label: string
}

export type StateFilterProps = {
  items: readonly StateFilterItem[]
  /** The accessible name of the `<nav>`: what the filter narrows, as _Stav_ or _Druh položky_. */
  label: string
}

/* The design system's `.vdm-statefilter`: pills on a tinted track, the chosen one raised. */
const filterStyle = css({
  backgroundColor: 'var(--bg-tertiary)',
  borderRadius: 'var(--radius-lg)',
  display: 'inline-flex',
  flexWrap: 'wrap',
  fontFamily: 'var(--font-family)',
  fontSize: '13px',
  gap: '2px',
  padding: '3px',
})

/* The design system draws the items as buttons; here they are links, so the address carries
   the choice (`?state=`) and the underline a link gets by default goes. The chosen one is read
   from `aria-current`. */
const itemStyle = css({
  alignItems: 'center',
  backgroundColor: 'transparent',
  border: 0,
  borderRadius: 'var(--radius-md)',
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  display: 'inline-flex',
  fontFamily: 'inherit',
  fontSize: 'inherit',
  gap: '6px',
  padding: '6px 12px',
  textDecoration: 'none',

  '&:hover': { color: 'var(--text-primary)' },
  '&[aria-current="true"]': {
    backgroundColor: 'var(--card-bg)',
    boxShadow: 'var(--shadow-sm)',
    color: 'var(--text-primary)',
    fontWeight: 'var(--font-weight-medium)',
  },
  /* After the chosen one, whose shadow the ring replaces; the items stand closer than the ring
     reaches, so the one in focus lies over its neighbours (`34b`). */
  '&:focus-visible': {
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
    position: 'relative',
    zIndex: 1,
  },
})

/* A count that waits on whoever reads it takes the ink of `WaitingCount`: the same part in
   another frame. */
const countStyle = css({
  color: 'var(--text-tertiary)',
  fontWeight: 'var(--font-weight-regular)',

  '&[data-attention]': WAITING_INK,
})

/**
 * The design system's `StateFilter` as links: each item is an address, so a filter can be
 * bookmarked and the back button undoes it (Publikace `11a`, _Volba, v adrese_; Žádosti `20b`).
 */
export function StateFilter(handle: Handle<StateFilterProps>) {
  return () => (
    <nav aria-label={handle.props.label} mix={filterStyle}>
      {handle.props.items.map((item) => (
        <a aria-current={item.isActive ? 'true' : undefined} href={item.href} mix={itemStyle}>
          {item.label}
          <span
            data-attention={item.isWaiting === true && item.count > 0 ? '' : undefined}
            mix={countStyle}
          >
            {item.count}
          </span>
        </a>
      ))}
    </nav>
  )
}
