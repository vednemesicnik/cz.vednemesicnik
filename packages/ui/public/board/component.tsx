import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the board's own. */
export type BoardProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-board`: its own width is what its columns' break reads. While a card is
   dragged, `board-marks.ts` says so, and its cursor is `important`, because the styles of what stands
   on the board, rendered after it, win over the board's. */
const boardStyle = css({
  color: 'var(--text-primary)',
  containerType: 'inline-size',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  minHeight: 0,
  minWidth: 0,

  '&[data-dragging], &[data-dragging] *': {
    cursor: 'grabbing !important',
    userSelect: 'none',
    WebkitUserSelect: 'none',
  },
  '&[data-dragging]:has([data-drop="refusing"]), &[data-dragging]:has([data-drop="refusing"]) *': {
    cursor: 'not-allowed !important',
  },
})

/* `.vdm-board__cols`. */
const columnsStyle = css({
  alignItems: 'stretch',
  display: 'flex',
  flex: '1 1 auto',
  gap: '12px',
  minHeight: 0,
  overflowX: 'auto',
  overscrollBehaviorX: 'contain',
  scrollSnapType: 'x mandatory',
})

/**
 * The design system's board: a row of `BoardColumn`s, the work moving from left to right. The
 * columns share its width while each keeps 216 px; on a narrower board the row scrolls sideways,
 * with the next column showing at the edge. It is as tall as its `mix` makes it in the page, and
 * each column scrolls its own list in that height.
 */
export function Board(handle: Handle<BoardProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <div {...attributes} data-board="" mix={[boardStyle, mix]}>
        <div mix={columnsStyle}>{children}</div>
      </div>
    )
  }
}
