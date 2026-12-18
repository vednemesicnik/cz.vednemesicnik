import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type DashcardMetaProps = {
  children?: RemixNode
  /** A due day that has passed: problem ink and weight beside the words that say so. */
  isLate?: boolean
}

/* The design system's `.vdm-dashcard__meta`, held to the card's foot by its top margin. */
const metaStyle = css({
  color: 'var(--text-secondary)',
  display: 'block',
  fontSize: '13px',
  lineHeight: 1.45,
  marginTop: 'auto',
  paddingTop: '6px',
  textWrap: 'pretty',

  '&[data-late]': {
    color: 'var(--state-problem-text)',
    fontWeight: 'var(--font-weight-semibold)',
  },
})

/**
 * A `Dashcard`'s foot: since when the oldest waits, the nearest due day, that nothing waits, or
 * that its number is not available now.
 */
export function DashcardMeta(handle: Handle<DashcardMetaProps>) {
  return () => {
    let { children, isLate = false } = handle.props
    return (
      <span data-late={isLate ? '' : undefined} mix={metaStyle}>
        <span class="vdm-sr-only">, </span>
        {children}
      </span>
    )
  }
}
