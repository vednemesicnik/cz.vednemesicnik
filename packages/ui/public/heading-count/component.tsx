import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-heading-count`: a figure, not a call, so it never competes with what waits. */
const countStyle = css({
  color: 'var(--text-tertiary)',
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 'var(--font-weight-regular)',
})

/**
 * The number of rows a section holds, after its heading and written also at 0. A space in the
 * text comes before it, so a screen reader says _Články 5_.
 */
export function HeadingCount(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <>
      {' '}
      <span mix={countStyle}>{handle.props.children}</span>
    </>
  )
}
