import { css } from 'remix/component'

import { WAITING_INK } from './waiting-ink.ts'

/**
 * The design system's `.vdm-statefilter__item`: a link of a `StateFilter`, or the `<summary>` its
 * pick opens by. The chosen one is read from `aria-current`. Under a finger the pill is 38 px and
 * its target the whole 44 px of the row.
 */
export const stateFilterItemStyle = css({
  alignItems: 'center',
  backgroundColor: 'transparent',
  border: 0,
  borderRadius: 'var(--radius-md)',
  boxSizing: 'border-box',
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  display: 'inline-flex',
  flex: 'none',
  fontFamily: 'inherit',
  fontSize: 'inherit',
  gap: '6px',
  minHeight: '30px',
  padding: '6px 12px',
  /* Also what holds the words for a screen reader inside the row, so they never widen the page. */
  position: 'relative',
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
    zIndex: 1,
  },

  '@media (pointer: coarse)': {
    minHeight: '38px',
    '&::after': { content: '""', inset: '-3px -1px', position: 'absolute' },
  },
})

/** `.vdm-statefilter__count`; one that waits on whoever reads it takes the ink of `WaitingCount`. */
export const stateFilterCountStyle = css({
  color: 'var(--text-tertiary)',
  flex: 'none',
  fontWeight: 'var(--font-weight-regular)',

  '&[data-attention]': WAITING_INK,
})
