import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { WaitLine } from '../wait-line/component.tsx'

/** Everything a `<section>` takes but a class, since the look is the column's own, and its name. */
export type BoardColumnProps = Omit<Props<'section'>, 'aria-label' | 'aria-labelledby' | 'class'>

/** What the column's `BoardColumnTitle` reads: the id the column is named by. */
export type BoardColumnContext = { titleId: string }

/* The design system's `.vdm-board__col`, with `--target` and `--refusing`. */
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
  position: 'relative',
  scrollSnapAlign: 'start',

  '@container (width < 900px)': { flex: '0 0 min(300px, calc(100% - 52px))' },
  '&[data-drop="target"]': {
    background: 'var(--bg-accent)',
    borderColor: 'var(--border-accent)',
  },
  '&[data-drop="refusing"]': { borderColor: 'var(--border-strong)' },
})

/* `.vdm-board__wait`: the column's box, rounded as the column is inside its border, so the line
   keeps to its corners. */
const waitStyle = css({
  borderRadius: 'calc(var(--radius-lg) - 1px)',
  display: 'none',
  inset: 0,
  overflow: 'hidden',
  pointerEvents: 'none',
  position: 'absolute',

  '[data-waiting] > &': { display: 'block' },
})

/**
 * A column of a `Board`, a section named by its `BoardColumnTitle`: a `BoardColumnHead`, then a
 * `BoardList` of cards or the sentence of an empty one, `BoardEmpty`, and a `BoardColumnFoot` where
 * there is something to say under them. What a card being dragged does to it is said by
 * `board-marks.ts`.
 */
export function BoardColumn(handle: Handle<BoardColumnProps, BoardColumnContext>) {
  let titleId = `board-column-title-${handle.id}`
  handle.context.set({ titleId })

  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <section {...attributes} aria-labelledby={titleId} mix={[columnStyle, mix]}>
        {children}
        <div aria-hidden="true" mix={waitStyle}>
          <WaitLine />
        </div>
      </section>
    )
  }
}
