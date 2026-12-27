import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-recordrow__late`: it moves to the next line whole. */
const lateStyle = css({
  color: 'var(--state-problem-text)',
  display: 'inline-block',
  fontWeight: 'var(--font-weight-semibold)',
  maxWidth: '100%',
})

/**
 * A due day that has passed, in a `RecordRowMeta`. The words have to say so too, since the ink
 * alone tells not everybody.
 */
export function RecordRowLate(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <span data-record-row-late="" mix={lateStyle}>
      {handle.props.children}
    </span>
  )
}
