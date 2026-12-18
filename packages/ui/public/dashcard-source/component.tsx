import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type DashcardSourceProps = { children?: RemixNode }

/* The design system's `.vdm-dashcard__source`: where the count comes from, small and quiet. */
const sourceStyle = css({
  color: 'var(--text-tertiary)',
  display: 'block',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 1.4,
})

/** A `Dashcard`'s first line: the app or the sheet that counted (_Účty_, _Tabulka Google_). */
export function DashcardSource(handle: Handle<DashcardSourceProps>) {
  return () => (
    <span mix={sourceStyle}>
      {handle.props.children}
      <span class="vdm-sr-only">, </span>
    </span>
  )
}
