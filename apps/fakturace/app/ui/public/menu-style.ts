import { css } from 'remix/component'

import { focusRing } from './focus.ts'

/**
 * The panel the menu of `row-actions.tsx` opens, and the rows inside it, which navigate or post to
 * an address of their own.
 */

export const menuPanel = css({
  background: 'var(--color-surface-raised)',
  border: '1px solid var(--color-line-control)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-lg)',
  minWidth: '232px',
  padding: '6px',
  position: 'absolute',
  right: 0,
  textAlign: 'start',
  top: 'calc(100% + 6px)',
  zIndex: 9,
})

export const menuItem = css({
  background: 'none',
  border: 0,
  borderRadius: 'var(--radius-sm)',
  color: 'var(--color-text)',
  cursor: 'pointer',
  display: 'block',
  font: 'inherit',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  padding: '7px 11px',
  textAlign: 'start',
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  width: '100%',

  '&:hover': {
    background: 'var(--color-hover-quiet)',
  },

  /* The outside ring, not the inset one: `menuPanel` sets no `overflow`, so nothing clips it.
     Without this the items keep whatever ring the browser draws — a different shape in each
     engine and, in dark, a Chrome blue sitting on a violet-accented app. */
  ...focusRing,
})
