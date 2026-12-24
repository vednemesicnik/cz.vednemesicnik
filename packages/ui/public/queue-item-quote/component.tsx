import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type QueueItemQuoteProps = Omit<Props<'blockquote'>, 'children' | 'class'> & {
  /** The message as the sender wrote it, or its parts where it `hasParts`. */
  children?: RemixNode
  /**
   * Holds `QueueItemOwn` and `QueueItemQuoted` in the order they were written, instead of a plain
   * text. Never together with `isClamped`.
   */
  hasParts?: boolean
  /** Cut at 12 lines, with `QueueItemMore` under it to open the rest. */
  isClamped?: boolean
}

/*
 * The design system's `.vdm-queue-item__quote`, `--clamp` and `--parts`: it keeps the sender's line breaks
 * and breaks anywhere inside a long address. On a settled card it takes the page's fill.
 */
const quoteStyle = css({
  backgroundColor: 'var(--bg-secondary)',
  borderRadius: 'var(--radius-md)',
  fontSize: '15px',
  lineHeight: 1.55,
  margin: 0,
  overflowWrap: 'anywhere',
  padding: '12px 16px',
  whiteSpace: 'pre-line',

  '[data-queue-item][data-settled] &': { backgroundColor: 'var(--bg-primary)' },
  '&[data-clamped]': {
    display: '-webkit-box',
    lineClamp: 12,
    overflow: 'hidden',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: 12,
  },
  '&[data-parts]': {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    whiteSpace: 'normal',
  },
})

/** The message a `QueueItem` waits on, quoted. Its other attributes reach the `<blockquote>` as they are. */
export function QueueItemQuote(handle: Handle<QueueItemQuoteProps>) {
  return () => {
    let { children, hasParts, isClamped, mix, ...attributes } = handle.props
    return (
      <blockquote
        {...attributes}
        data-clamped={isClamped === true ? '' : undefined}
        data-parts={hasParts === true ? '' : undefined}
        data-queue-item-quote=""
        mix={[quoteStyle, mix]}
      >
        {children}
      </blockquote>
    )
  }
}
