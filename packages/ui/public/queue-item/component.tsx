import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type QueueItemProps = Omit<Props<'li'>, 'class'> & {
  /** The decision is made: the card keeps its place until the next load, on the accent fill. */
  isSettled?: boolean
}

/*
 * The design system's `.vdm-queue-item` and `--settled`: a card surface without
 * `overflow: hidden`, so the „⋯“ menu is never clipped. Positioned, so a wait line along its top
 * edge takes the card as its containing block.
 */
const queueItemStyle = css({
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--card-border)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-sm)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '14px',
  minWidth: 0,
  padding: '20px',
  position: 'relative',

  '&[data-settled]': {
    backgroundColor: 'var(--bg-accent)',
    borderColor: 'var(--border-accent)',
    boxShadow: 'none',
  },
})

/**
 * The design system's queue item: one message that waits for a person's decision. Its parts go
 * into the children in this order: `QueueItemHead`, `QueueItemQuote` and `QueueItemMore`,
 * `QueueItemSent`, then `QueueItemActions` or `QueueItemCompose` in their place. Its attributes
 * reach the `<li>` as they are, the card's anchor `id` among them. The `id` keys the card too: the
 * runtime, updating a page in place, pairs cards by it, so one that moves keeps its own focus and
 * what was opened in it.
 */
export function QueueItem(handle: Handle<QueueItemProps>) {
  return () => {
    let { isSettled, mix, ...attributes } = handle.props
    return (
      <li
        data-rmx-key={attributes.id}
        {...attributes}
        data-queue-item=""
        data-settled={isSettled === true ? '' : undefined}
        mix={[queueItemStyle, mix]}
      />
    )
  }
}
