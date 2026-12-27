import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-recordrow__note`. */
const noteStyle = css({ display: 'block', whiteSpace: 'pre-line' })

/**
 * A text of its own under the facts of a `RecordRowMeta`, such as why a meeting was cancelled, with
 * its line breaks. A long one somebody wrote is given to a `RecordRow` as its beginning, in one line,
 * since the row leads to the whole of it and is read out as the name of the link.
 */
export function RecordRowNote(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <span data-record-row-note="" mix={noteStyle}>
      {handle.props.children}
    </span>
  )
}
