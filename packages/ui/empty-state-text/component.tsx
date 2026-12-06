import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* A measure of about 75 characters, and 12 px before the next step; as the last part it adds no
   space below (mndtjoni). */
const textStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: '0 0 12px',
  maxWidth: '520px',
  textWrap: 'pretty',

  '[data-empty-state] > &:last-child': { marginBottom: 0 },
})

/** The sentence of an `EmptyState`, under its title or alone in an empty section. */
export function EmptyStateText(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <p data-empty-state-text="" mix={textStyle}>
      {handle.props.children}
    </p>
  )
}
