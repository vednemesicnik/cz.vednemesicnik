import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type DashcardAgeProps = { children?: RemixNode }

/* The design system's `.vdm-dashcard__age`: small and quiet, under the meta. */
const ageStyle = css({
  color: 'var(--text-tertiary)',
  display: 'block',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 1.4,
})

/**
 * When a kept answer was taken (_stav v 9:40_), under a `Dashcard`'s meta, so somebody who has
 * just done the work can tell why the number does not match yet.
 */
export function DashcardAge(handle: Handle<DashcardAgeProps>) {
  return () => (
    <span mix={ageStyle}>
      <span class="vdm-sr-only">, </span>
      {handle.props.children}
    </span>
  )
}
