import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type QueueItemActionsProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-queue-item__actions`. */
const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
})

/**
 * The row of what can be done about a `QueueItem`'s message, and the row of a
 * `QueueItemCompose`'s send and cancel. Its attributes reach the `<div>` as they are.
 */
export function QueueItemActions(handle: Handle<QueueItemActionsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-queue-item-actions="" mix={[actionsStyle, mix]} />
  }
}
