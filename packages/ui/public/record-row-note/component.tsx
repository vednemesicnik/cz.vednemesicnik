import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-recordrow__note`. */
const noteStyle = css({ display: 'block' })

/** A sentence of its own under the facts of a `RecordRowMeta`, such as why a meeting was cancelled. */
export function RecordRowNote(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <span data-record-row-note="" mix={noteStyle}>
      {handle.props.children}
    </span>
  )
}
