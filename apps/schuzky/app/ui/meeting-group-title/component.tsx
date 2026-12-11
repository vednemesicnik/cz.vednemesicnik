import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

import { MeetingGroup } from '../meeting-group/component.tsx'

/* 18/600 on a computer and 16/600 on a phone, as `11a` and `11c` draw the group's heading. */
const titleStyle = css({
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: '18px',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.4,
  margin: 0,
  [PHONE]: { fontSize: 'var(--font-size-md)' },
})

/** The `<h2>` that names its `MeetingGroup`; the number of rows after it is a `HeadingCount`. */
export function MeetingGroupTitle(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <h2 id={handle.context.get(MeetingGroup).titleId} mix={titleStyle}>
      {handle.props.children}
    </h2>
  )
}
