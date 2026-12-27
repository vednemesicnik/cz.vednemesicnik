import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the board's own. */
export type BoardProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-board`: its own width is what its columns' break reads. */
const boardStyle = css({
  color: 'var(--text-primary)',
  containerType: 'inline-size',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  minHeight: 0,
  minWidth: 0,
})

/* `.vdm-board__cols`. Positioned, so that an absolute `.vdm-sr-only` in a card stays inside the
   scroller instead of widening the whole page. */
const columnsStyle = css({
  alignItems: 'stretch',
  display: 'flex',
  flex: '1 1 auto',
  gap: '12px',
  minHeight: 0,
  overflowX: 'auto',
  overscrollBehaviorX: 'contain',
  position: 'relative',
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
