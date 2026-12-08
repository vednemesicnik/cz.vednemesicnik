import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/*
 * The design system's `.vdm-detail-section__head`: the title and what stands beside it, which
 * goes under the title, 8 px lower, when the two do not fit on one line. 8 px keeps it with the
 * title rather than with the section's content, which starts 12 px under the head.
 */
const headStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px 16px',
  justifyContent: 'space-between',
})

/** The row of a `DetailSection`'s title and its `DetailSectionActions`. */
export function DetailSectionHead(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={headStyle}>{handle.props.children}</div>
}
