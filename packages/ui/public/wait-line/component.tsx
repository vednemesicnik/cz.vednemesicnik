import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type WaitLineProps = Omit<Props<'span'>, 'aria-hidden' | 'children' | 'class'> & {
  /**
   * Where the line stands: in the flow by default, along the top edge of its containing block
   * (`edge`), or along the window's top edge over everything (`window`, a move to another page).
   */
  place?: 'edge' | 'window'
}

/*
 * The design system's `.vdm-waitline` and `--window`: a 3 px track with a segment that travels
 * along it, still in the middle for reduced motion, and in the system's own colours where forced
 * colours would drop the background. Its places are the component's, not a caller's `mix`: the
 * design system draws the line as the top edge of whatever changes, or of the window.
 */
const lineStyle = css({
  '@keyframes vdm-wait-line-slide': {
    from: { transform: 'translateX(-100%)' },
    to: { transform: 'translateX(334%)' },
  },
  backgroundColor: 'var(--bg-tertiary)',
  display: 'block',
  height: '3px',
  overflow: 'hidden',
  position: 'relative',

  '&::after': {
    animation: 'vdm-wait-line-slide 1.6s ease-in-out infinite',
    backgroundColor: 'var(--primary)',
    bottom: 0,
    content: '""',
    left: 0,
    position: 'absolute',
    top: 0,
    width: '30%',
  },
  '&[data-place="edge"]': { left: 0, position: 'absolute', right: 0, top: 0 },
  '&[data-place="window"]': {
    left: 0,
    pointerEvents: 'none',
    position: 'fixed',
    right: 0,
    top: 0,
    zIndex: 'var(--z-notification)',
  },
  '@media (prefers-reduced-motion: reduce)': { '&::after': { animation: 'none', left: '35%' } },
  '@media (forced-colors: active)': {
    backgroundColor: 'Canvas',
    forcedColorAdjust: 'none',
    '&::after': { backgroundColor: 'CanvasText' },
  },
})

/**
 * The one mark for _waiting for the server, this part will change_, shown after a moment: a line
 * along the top edge of what changes, or of the window when the whole page will. It is hidden from
 * a screen reader, which hears one `role="status"` sentence beside it.
 */
export function WaitLine(handle: Handle<WaitLineProps>) {
  return () => {
    let { mix, place, ...attributes } = handle.props
    return (
      <span
        {...attributes}
        aria-hidden="true"
        data-place={place}
        data-wait-line=""
        mix={[lineStyle, mix]}
      ></span>
    )
  }
}
