import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-recordrow__meta`. */
const metaStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  gridArea: 'meta',
  lineHeight: 1.5,
  minWidth: 0,
})

/**
 * The facts under a `RecordRowTitle`, the one that decides whether to open the row now first (a due
 * day, the day of a meeting), then a `RecordRowNote` when there is one.
 */
export function RecordRowMeta(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <span data-record-row-meta="" mix={metaStyle}>
      {handle.props.children}
    </span>
  )
}
