import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type CharacterCountProps = {
  /** The field's hint, at the start of the line. */
  children?: RemixNode
  /** How many characters the text has now, counted as the server counts them. */
  length: number
  limit: number
}

/* The design system's `.vdm-field__hint--counted`. */
const lineStyle = css({ display: 'flex', gap: '12px', justifyContent: 'space-between' })

/* `.vdm-field__count`. */
const countStyle = css({
  flex: 'none',
  fontVariantNumeric: 'tabular-nums',
  marginInlineStart: 'auto',
  whiteSpace: 'nowrap',
})

const FIGURES = new Intl.NumberFormat('cs-CZ')

/**
 * A `Field`'s hint with how much of a limited text is written, _31 / 120_. The count may pass the
 * limit: the field takes no `maxlength`, which would cut a pasted text without a word, and the
 * form's answer says what to shorten. It is no live region, so nothing is said at every key; a
 * screen reader hears it with the hint when the field is focused.
 */
export function CharacterCount(handle: Handle<CharacterCountProps>) {
  return () => {
    let { children, length, limit } = handle.props
    return (
      <span mix={lineStyle}>
        <span>{children}</span>
        <span data-character-count="" mix={countStyle}>
          {`${FIGURES.format(length)}\u00a0/\u00a0${FIGURES.format(limit)}`}
        </span>
      </span>
    )
  }
}
