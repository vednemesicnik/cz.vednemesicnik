import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/** What the column's `BoardColumnTitle` reads: the id the column is named by. */
export type BoardColumnContext = { titleId: string }

/* The design system's `.vdm-board__col`. */
const columnStyle = css({
  background: 'var(--bg-secondary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  display: 'flex',
  flex: '1 0 216px',
  flexDirection: 'column',
  minHeight: 0,
  minWidth: 0,
  scrollSnapAlign: 'start',

  '@container (width < 900px)': { flex: '0 0 min(300px, calc(100% - 52px))' },
})

/**
 * A column of a `Board`, a section named by its `BoardColumnTitle`: a `BoardColumnHead`, then a
 * `BoardList` of cards or the sentence of an empty one, `BoardEmpty`.
 */
export function BoardColumn(handle: Handle<{ children?: RemixNode }, BoardColumnContext>) {
  let titleId = `board-column-title-${handle.id}`
  handle.context.set({ titleId })

  return () => (
    <section aria-labelledby={titleId} mix={columnStyle}>
      {handle.props.children}
    </section>
  )
}
