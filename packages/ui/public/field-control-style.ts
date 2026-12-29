import { css } from 'remix/component'

/*
 * The design system's `.vdm-field__input`, with its error and its lock (`--error`, `--locked`) as
 * the data attributes the control writes. The rules stand in the order that keeps the reference
 * copy's outcome: hovered, an invalid field keeps the hover's border, a locked one its own, and
 * focus wins over both.
 */
const CONTROL = {
  backgroundColor: 'var(--bg-primary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  padding: '10px 14px',
  transition: 'border-color var(--transition-fast), box-shadow var(--transition-fast)',

  '&::placeholder': { color: 'var(--text-tertiary)' },
  '&[data-invalid]': { borderColor: 'var(--error)' },
  /* Readable, never only greyed: the reason stands under it as the hint. */
  '&[data-locked]': {
    backgroundColor: 'var(--bg-disabled)',
    borderColor: 'var(--border)',
    color: 'var(--text-secondary)',
    cursor: 'not-allowed',
  },
  '&:hover': { borderColor: 'var(--border-hover)' },
  '&[data-locked]:hover': { borderColor: 'var(--border)' },
  '&:focus-visible': {
    borderColor: 'var(--border-accent)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  '&[data-invalid]:focus-visible': { boxShadow: 'var(--focus-shadow-error)' },
}

/**
 * The look of `FieldInput`, and of a code copied by hand from an e-mail (`data-code`): a
 * fixed-width face with space between the characters, so nothing is misread (Žádosti's `10b`).
 */
export const inputStyle = css({
  ...CONTROL,

  '&[data-code]': {
    fontFamily: 'ui-monospace, monospace',
    fontSize: '22px',
    letterSpacing: '0.2em',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  /* In a `RepeatedRow` it fills its track, as tall as the cross at the row's end. */
  '[data-repeated-row] &': { boxSizing: 'border-box', height: '44px', minWidth: 0, width: '100%' },
})

/**
 * The look of `FieldSelect`: the input's, with room for the chevron `FieldSelect` draws in place of
 * the browser's arrow. A chosen option that does not fit ends in „…“, and nothing chosen yet in a
 * required field is in the placeholder's ink.
 */
export const selectStyle = css({
  ...CONTROL,
  appearance: 'none',
  boxSizing: 'border-box',
  cursor: 'pointer',
  minWidth: 0,
  overflow: 'hidden',
  paddingInlineEnd: '40px',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  width: '100%',

  '&:disabled': { cursor: 'not-allowed' },
  '&:required:invalid': { color: 'var(--text-tertiary)' },
  '& option': { backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)' },
  '[data-repeated-row] &': { height: '44px' },
})

/**
 * The look of `FieldTextarea`: the input's, with `.vdm-field__textarea`, and the answer box of a
 * queue card three lines taller (`QueueItemCompose`).
 */
export const textareaStyle = css({
  ...CONTROL,
  lineHeight: 1.5,
  minHeight: '90px',
  resize: 'vertical',

  '[data-queue-item-compose] &': { minHeight: '144px' },
})
