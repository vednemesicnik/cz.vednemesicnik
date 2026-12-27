import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<p>` takes but a class, since the look is the refusal's own. */
export type BoardRefusalProps = Omit<Props<'p'>, 'class'>

/* The design system's `.vdm-board__refuse`, fixed in the window, since the row of columns would cut
   off what hangs over its edge. */
const refusalStyle = css({
  '@keyframes vdm-board-refuse': { from: { opacity: 0 } },
  animation: 'vdm-board-refuse 150ms ease-in-out 150ms backwards',
  background: 'var(--tooltip-bg)',
  /* Seen only where forced colours drop the background. */
  border: '1px solid transparent',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-lg)',
  boxSizing: 'border-box',
  color: 'var(--tooltip-text)',
  fontFamily: 'var(--font-family)',
  fontSize: '13px',
  fontWeight: 'var(--font-weight-medium)',
  lineHeight: 1.45,
  margin: 0,
  padding: '7px 11px',
  pointerEvents: 'none',
  position: 'fixed',
  textWrap: 'pretty',
  zIndex: 1,
})

/**
 * The sentence that says what a `BoardColumn` does take, by the dragged card it does not. The script
 * that drags gives it the card's width and place: under the card, or over it where the window ends.
 * It comes after a moment, so a card on its way across a column says nothing, and a press goes
 * through it.
 */
export function BoardRefusal(handle: Handle<BoardRefusalProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} mix={[refusalStyle, mix]} />
  }
}
