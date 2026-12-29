import { css } from 'remix/component'

import { focusRing } from './focus.ts'

/**
 * The panel a menu trigger opens, and the rows inside it.
 *
 * A flat style module rather than a component, for the same reason `button.ts` is one: what
 * two callers share here is the paint, not the markup. `row-actions.tsx` draws rows that
 * navigate or post to a URL of their own; `split-action/` draws rows that are submit buttons
 * in the act's one form, each carrying the variant it stands for. Those are different
 * elements with different attributes, and folding them into one component would mean a
 * component branching on which of two shapes its caller wanted.
 *
 * What is deliberately **not** here is the trigger's own tint. `Řádek tabulky → Spouštěč menu`
 * paints an open trigger `--color-control-open`, and the split button is the one trigger that
 * must not take it: *„je to krok od bílé plochy secondary, na akcentní výplni by byl krok
 * k ní."* A shared style would hand it over by default.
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
