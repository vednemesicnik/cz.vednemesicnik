import { css } from 'remix/component'

/**
 * How a text input looks, as one shared mixin.
 *
 * `css()` infers its node type at the call site, so it combines with an event handler on the
 * same element: `mix={[inputStyle, on('input', …)]}`. The hydrated islands need handlers on
 * their inputs, and the static form and the islands must look identical, so both use this.
 */
export const inputStyle = css({
  appearance: 'none',
  background: 'var(--color-surface-raised)',
  border: '1px solid var(--color-line-control)',
  borderRadius: 'var(--radius-md)',
  /* The token rather than the bespoke `0 1px 1px …/.03` this used to carry. That value
     was tuned against white and does nothing on charcoal, and only the token has a dark
     opacity to switch to. It costs a slightly deeper shadow in light. */
  boxShadow: 'var(--shadow-sm)',
  color: 'var(--color-text)',
  font: 'inherit',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  minHeight: '36px',
  minWidth: 0,
  padding: '6px 10px',

  '&::placeholder': {
    /* Measured rather than left to the browser: its default grey misses 4.5:1 against
       the field, and the design calls for a placeholder a step quieter than typed text
       without dropping below that bar. The token holds that in both schemes — it steps
       to charcoal-400 in dark, where the field is charcoal-700. */
    color: 'var(--color-ink-soft)',
    opacity: 1,
  },

  /*
   * `:focus`, not `:focus-visible`. A text field earns its ring on any focus,
   * including a click — unlike a button, where a click ring is noise.
   */
  '&:focus': {
    borderColor: 'var(--color-accent)',
    boxShadow: '0 0 0 3px color-mix(in srgb, var(--color-focus) 18%, transparent)',
    outline: 'none',
  },

  '&[aria-invalid="true"]': {
    borderColor: 'var(--color-danger-solid)',
    boxShadow: '0 0 0 3px color-mix(in srgb, var(--color-danger-solid) 12%, transparent)',
  },

  '&:disabled': {
    background: 'var(--color-neutral-100)',
    borderColor: 'var(--color-line-control)',
    boxShadow: 'none',
    color: 'var(--color-ink-soft)',
    cursor: 'not-allowed',
  },
})

/**
 * A field that shows no box until it is being used — for the invoice's line items,
 * where the design asks for "a row without a frame; the field appears the moment
 * you type". Layered *after* `inputStyle`, whose metrics it keeps, so the text does
 * not shift by a pixel when the border arrives.
 */
export const quietInputStyle = css({
  background: 'transparent',
  borderColor: 'transparent',
  boxShadow: 'none',

  '&:hover:not(:disabled):not(:focus)': {
    borderColor: 'var(--color-line-control)',
  },

  /*
   * The frame and ring are spelled out again rather than inherited from `inputStyle`,
   * because a later mixin's plain rules beat an earlier one's `:focus` — the cascade here
   * goes by the order the mixins are composed in, not by selector specificity. So the
   * `borderColor: transparent` above was quietly cancelling the focus frame, and a focused
   * field in the items table was signalled by nothing but a white background. Measured, not
   * guessed: `getComputedStyle` on a focused field returned `rgba(0, 0, 0, 0)` and
   * `box-shadow: none`.
   */
  '&:focus': {
    background: 'var(--color-surface-raised)',
    borderColor: 'var(--color-accent)',
    boxShadow: '0 0 0 3px color-mix(in srgb, var(--color-focus) 18%, transparent)',
  },

  /*
   * Italic, because the field has no frame. In a bordered field the edge says where the
   * value would go, so grey is enough to tell a placeholder from typed text; in a table
   * row there is no edge, and an upright grey `Popis položky` reads as a description
   * somebody wrote in a lighter ink. Italic is the quietest way to say "not content yet".
   *
   * The rule is the missing border's, not this column's — any borderless field takes it.
   */
  '&::placeholder': {
    color: 'var(--color-ink-faint)',
    fontStyle: 'italic',
    opacity: 1,
  },

  /*
   * **Loudness follows the moment, not the meaning.** While somebody is typing, the error
   * only recolours: a frame appearing mid-word, in a table whose whole point is that rows
   * carry no boxes, is geometry arriving unasked. Where nobody is typing — a refused save,
   * a stored koncept opened to be edited — the same field takes the ordinary frame, ring
   * and sentence every other input in the app gets, and the table has one terminal shape
   * for an error instead of two. Design settled this on 19 Aug 2026; `data-loud` says the
   * error is known and nobody is typing, which is a moment and not a severity.
   */
  '&[aria-invalid="true"]': {
    borderColor: 'transparent',
    boxShadow: 'none',
    /* The ink of the state, not its solid: at 13.5px the lighter of the two does not
       carry. The weight is the half of it that survives without colour at all — which is
       what makes this hold in dark too, where the ink is the lighter of the pair. */
    color: 'var(--color-danger-ink)',
    fontWeight: 500,
  },

  '&[aria-invalid="true"]:focus': {
    borderColor: 'var(--color-danger-solid)',
    boxShadow: '0 0 0 3px color-mix(in srgb, var(--color-danger-solid) 12%, transparent)',
  },

  /* Both shapes live in this one block on purpose: the two selectors weigh the same, so
     the later takes the transparent border back off, which across two blocks would hang on the
     order the page inserted them in. */
  '&[data-loud]': {
    background: 'var(--color-surface-raised)',
    borderColor: 'var(--color-danger-solid)',
    boxShadow: '0 0 0 3px color-mix(in srgb, var(--color-danger-solid) 12%, transparent)',
  },
})

/**
 * The sentence under a row of the items table, on the full width of the table.
 *
 * Not in the cell under its field: *„Vyplňte popis položky."* in the `Popis` column wraps to
 * three lines and grows the row by more than the sentence weighs, and two errors in one row
 * would each wrap to a different width. Design's answer of 19 Aug 2026 — the field keeps the
 * frame and the ring, the sentence moves to a subrow.
 */
export const rowErrorStyle = css({
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  paddingBottom: '6px',

  '& > span': { display: 'block' },
})
