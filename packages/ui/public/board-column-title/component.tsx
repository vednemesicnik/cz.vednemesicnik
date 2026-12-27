import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { BoardColumn } from '../board-column/component.tsx'

/* The design system's `.vdm-board__title`. */
const titleStyle = css({
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.4,
  margin: 0,
  minWidth: 0,
})

/** The `<h2>` that names its `BoardColumn`, with the number of its cards in a `HeadingCount`. */
export function BoardColumnTitle(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <h2 id={handle.context.get(BoardColumn).titleId} mix={titleStyle}>
      {handle.props.children}
    </h2>
  )
}
