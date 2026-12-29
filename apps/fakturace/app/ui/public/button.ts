import { css } from 'remix/component'

import { RING } from './focus.ts'

/**
 * The app's buttons: what every button shares, its size, its tone and the ring.
 *
 * None of them sets a `type`, so every `<button>` that wears one says its own: without it a
 * button in a form submits the form.
 *
 * The shape comes from the design's `.btn`: 36 px tall, 8 px radius, weight 500,
 * slightly tightened tracking. Its two rules about behaviour are worth repeating
 * because they are why there is no `destructive` primary here:
 *
 * - one primary per screen;
 * - an irreversible action never sits next to a primary button — it goes in a
 *   dialog, and its confirm is the red one.
 */

const PRESSED = ':not(:disabled):not([aria-disabled="true"])'

/* A wash laid over whatever the button already is, rather than a colour of its own.
   `--color-row-hover` would have done in light, but in dark it and
   `--color-surface-raised` are both charcoal-700 — a flat hover colour would be the
   surface it sits on. Stacking the wash twice is the pressed state. */
const QUIET_WASH = 'linear-gradient(var(--color-hover-quiet), var(--color-hover-quiet))'

/** What a button is before it has a size or a tone. */
const base = css({
  alignItems: 'center',
  appearance: 'none',
  boxSizing: 'border-box',
  display: 'inline-flex',
  flexDirection: 'row',
  fontFamily: '"Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif',
  fontFeatureSettings: '"cv01" on, "ss01" on',
  fontStyle: 'normal',
  gap: '4px',
  justifyContent: 'center',
  margin: 0,
  maxWidth: '100%',
  paddingBlock: 0,
  paddingInline: '12px',
  textDecoration: 'none',
  textShadow: 'none',
  userSelect: 'none',
  verticalAlign: 'top',
  WebkitUserSelect: 'none',
  whiteSpace: 'nowrap',
  width: 'max-content',

  '&:disabled, &[aria-disabled="true"]': {
    cursor: 'not-allowed',
    opacity: 0.55,
  },
})

const shape = css({
  borderRadius: 'var(--radius-md)',
  /*
   * `sm` is the design system's own `.btn` size. `rowAction` drops to `xs` on purpose —
   * that is the design's separate size for a table row.
   *
   * `normal` tracking, because 04 reserves `tight` for headings from `md` up and a button
   * label is ordinary text whatever its size.
   */
  fontSize: 'var(--font-size-sm)',
  fontWeight: 500,
  letterSpacing: 'var(--tracking-normal)',
  lineHeight: 'var(--line-height-sm)',
  minHeight: '36px',
})

/*
 * The four tones, all in the layer `defaults`, under every other `css()` block. The blocks
 * themselves share one layer, where a tone's `:hover` and `:active` would outrank the plain colour of a
 * block mixed in beside it; from `defaults` a tone yields to whatever that block sets.
 */
const accent = css({
  '@layer defaults': {
    background: 'var(--color-accent)',
    border: '1px solid var(--color-accent)',
    boxShadow: 'var(--shadow-sm)',
    color: 'var(--color-on-accent)',

    '&:hover:not(:disabled)': {
      background: 'var(--color-accent-600)',
      border: '1px solid var(--color-accent-600)',
    },

    [`&:active${PRESSED}`]: {
      background: 'var(--color-accent-700)',
      border: '1px solid var(--color-accent-700)',
      transform: 'translateY(1px)',
    },
  },
})

const neutral = css({
  '@layer defaults': {
    background: 'var(--color-surface-raised)',
    border: '1px solid var(--color-line-control)',
    boxShadow: 'var(--shadow-sm)',
    color: 'var(--color-text)',

    '&:hover:not(:disabled)': {
      background: `${QUIET_WASH}, var(--color-surface-raised)`,
    },

    [`&:active${PRESSED}`]: {
      background: `${QUIET_WASH}, ${QUIET_WASH}, var(--color-surface-raised)`,
      border: '1px solid var(--color-line-control)',
    },
  },
})

const ghost = css({
  '@layer defaults': {
    background: 'transparent',
    border: '1px solid transparent',
    color: 'var(--color-accent-600)',

    '&:hover:not(:disabled)': {
      background: 'var(--color-accent-100)',
      color: 'var(--color-accent-800)',
    },

    [`&:active${PRESSED}`]: {
      background: 'var(--color-accent-100)',
      color: 'var(--color-accent-800)',
    },
  },
})

/*
 * Cancelling an invoice is irreversible, and it should not look like "Uhrazeno" sitting
 * next to it.
 */
const destructive = css({
  '@layer defaults': {
    background: 'transparent',
    border: '1px solid transparent',
    color: 'var(--color-danger-ink)',

    '&:hover:not(:disabled)': {
      background: 'var(--color-danger-fill)',
      color: 'var(--color-danger-ink)',
    },
  },
})

/**
 * The table row's action size — 28 px tall, `xs` text.
 *
 * The design gives a row exactly one visible action plus an overflow menu, so that
 * every row is one height. This app has no menu yet, so a row still shows its two
 * or three actions; the size is the design's regardless.
 */
const rowAction = css({
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  minHeight: '28px',
  padding: '0 10px',
  textDecoration: 'none',
  whiteSpace: 'nowrap',
})

/*
 * The app's one ring, on the buttons too. `outline` is nobody else's property, so nothing in the
 * tuples below takes it away.
 *
 * One ring for the whole application, offset by 2 px: `01 Primitiva a sémantika` describes `--color-focus`
 * as the `:focus-visible` ring and the system draws it on everything focusable. A button has
 * room around it, so the ring goes outside — the shape `focus.ts` calls `focusRing`.
 */
const focus = css({
  '&:focus-visible': {
    outline: RING,
    outlineOffset: '2px',
  },
})

/*
 * Nested tuples rather than one flat spread. `mix` accepts nested arrays, and
 * keeping each group as its own tuple preserves the positional types — flattening
 * them into a mutable array collapses the elements into a union that no longer
 * fits a specific host element like HTMLButtonElement.
 */
export const primaryButton = [base, shape, accent, focus] as const
export const secondaryButton = [base, shape, neutral, focus] as const
export const ghostButton = [base, shape, ghost, focus] as const
export const rowActionButton = [base, shape, neutral, rowAction, focus] as const
/* `7k` draws the popover's pair at the row's size rather than the page's: the panel is a
   small thing said beside the document, and a 36 px button in it reads as a form. */
export const smallGhostButton = [base, shape, ghost, rowAction, focus] as const
export const smallPrimaryButton = [base, shape, accent, rowAction, focus] as const
export const destructiveRowActionButton = [base, shape, rowAction, destructive, focus] as const
