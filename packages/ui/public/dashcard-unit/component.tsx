import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type DashcardUnitProps = { children?: RemixNode }

/* The design system's `.vdm-dashcard__unit`: a smaller word in the figure's line. */
const unitStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-regular)',
  marginLeft: '6px',
})

/**
 * The word after a progress card's figure, invariant whatever the number (_schváleno_), inside
 * `DashcardCount`.
 */
export function DashcardUnit(handle: Handle<DashcardUnitProps>) {
  return () => (
    <span mix={unitStyle}>
      <span class="vdm-sr-only"> </span>
      {handle.props.children}
    </span>
  )
}
