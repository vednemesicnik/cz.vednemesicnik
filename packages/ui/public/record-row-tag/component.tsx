import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { PHONE } from '../page-column.ts'

/* The design system's `.vdm-recordrow__tag`, a flex box so that the tag inside stands at its top
   rather than on a line of text. */
const tagStyle = css({
  display: 'flex',
  gridArea: 'tag',
  justifySelf: 'end',
  marginInlineStart: '24px',
  [PHONE]: { marginInlineStart: '12px' },
})

/**
 * The place of a `StatusTag` in a `RecordRow`. A list whose heading already names the state of its
 * rows has none.
 */
export function RecordRowTag(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <span data-record-row-tag="" mix={tagStyle}>
      {handle.props.children}
    </span>
  )
}
