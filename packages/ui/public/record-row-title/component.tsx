import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { PHONE } from '../page-column.ts'

/* The design system's `.vdm-recordrow__title`, with what a link and `--unlinked` do to it. */
const titleStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)',
  gridArea: 'title',
  lineHeight: 1.4,
  minWidth: 0,

  '[data-unlinked] > &': { color: 'var(--text-secondary)' },
  'a[data-record-row]:hover &': { textDecoration: 'underline', textUnderlineOffset: '2px' },
  [PHONE]: { fontSize: '15px' },
})

/** What a `RecordRow` or an `UnlinkedRecordRow` is called. It wraps whole. */
export function RecordRowTitle(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <span data-record-row-title="" mix={titleStyle}>
      {handle.props.children}
    </span>
  )
}
