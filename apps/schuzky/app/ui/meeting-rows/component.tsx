import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The bordered box of `11a` and `11d`, its rows parted by a hairline. */
const rowsStyle = css({
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  listStyle: 'none',
  margin: 0,
  padding: 0,
})

/** The list of a group's `MeetingRow`s, or of the archive's. */
export function MeetingRows(handle: Handle<{ children?: RemixNode }>) {
  return () => <ul mix={rowsStyle}>{handle.props.children}</ul>
}
