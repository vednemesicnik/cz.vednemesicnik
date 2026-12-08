import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type HistoryProps = {
  children?: RemixNode
  /** The list's name for a screen reader, where the page has no heading over it. */
  label?: string
}

/* The design system's `.vdm-history`: its own width is what its items' break reads. */
const historyStyle = css({
  containerType: 'inline-size',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  listStyle: 'none',
  margin: 0,
  padding: 0,
})

/**
 * The design system's `History`: what happened to a thing, one `HistoryItem` per event, in the
 * order the page gives them.
 */
export function History(handle: Handle<HistoryProps>) {
  return () => (
    <ol aria-label={handle.props.label} data-history="" mix={historyStyle}>
      {handle.props.children}
    </ol>
  )
}
