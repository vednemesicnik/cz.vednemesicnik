import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type TallyProps = Omit<Props<'div'>, 'class'>

/*
 * The design system's `.vdm-tally`: three fixed tracks, so the same count stands under itself in
 * every row and nothing moves when the numbers come. A count of zero leaves its track empty. Three
 * two-digit counts take 263 px.
 */
const tallyStyle = css({
  alignItems: 'center',
  boxSizing: 'border-box',
  color: 'var(--text-secondary)',
  columnGap: '6px',
  display: 'grid',
  fontFamily: 'var(--font-family)',
  fontSize: '13px',
  fontVariantNumeric: 'tabular-nums',
  gridTemplateColumns: '66px 108px max-content',
  justifyContent: 'start',
  lineHeight: 1.2,
  minHeight: '32px',
  position: 'relative',
  width: '100%',
})

/**
 * How a group stands at one option, counted by the estimate of each person's calendar:
 * `TallyCount`s and a `TallyOpen`, or a `TallyNote` in their place. While the numbers are awaited
 * it holds `WaitLine` at its `edge` and no number: an old one is never left standing. It keeps its
 * height with nothing in it. Its attributes reach the `<div>`.
 */
export function Tally(handle: Handle<TallyProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-tally="" mix={[tallyStyle, mix]} />
  }
}
