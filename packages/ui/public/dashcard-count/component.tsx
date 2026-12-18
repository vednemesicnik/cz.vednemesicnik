import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type DashcardCountProps = {
  /** The figure, and on a progress card its `DashcardUnit`. */
  children?: RemixNode
  /** No figure to show: a dash only the eye reads, since the card's meta says why. */
  isMissing?: boolean
}

/*
 * The design system's `.vdm-dashcard__count`: the large figure, its digits of one width, in
 * tertiary ink on a card that counts nothing or could not ask.
 */
const countStyle = css({
  color: 'var(--text-primary)',
  display: 'block',
  fontSize: 'var(--font-size-2xl)',
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.15,
  marginTop: '4px',
  whiteSpace: 'nowrap',

  '[data-dashcard][data-state] > &': { color: 'var(--text-tertiary)' },
})

/** A `Dashcard`'s figure, over its label so the figures of a row stand at one height (`11c`). */
export function DashcardCount(handle: Handle<DashcardCountProps>) {
  return () => {
    let { children, isMissing = false } = handle.props
    if (isMissing) {
      return (
        <span aria-hidden="true" mix={countStyle}>
          –
        </span>
      )
    }
    return (
      <span mix={countStyle}>
        {children}
        <span class="vdm-sr-only">, </span>
      </span>
    )
  }
}
