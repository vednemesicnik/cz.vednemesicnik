import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type QueueItemComposeProps = Omit<Props<'form'>, 'class'>

/*
 * The design system's `.vdm-queue-item__compose`. Its textarea, three lines taller, is
 * `FieldTextarea`'s own rule on `[data-queue-item-compose]`.
 */
const composeStyle = css({
  borderTop: '1px solid var(--border)',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  paddingTop: '14px',
})

/**
 * The reply written on a `QueueItem`: a form that stands in place of its `QueueItemActions`,
 * with a `QueueItemActions` of its own for the send and the cancel. Its attributes reach the
 * `<form>` as they are, a `mix` with a `ref` included.
 */
export function QueueItemCompose(handle: Handle<QueueItemComposeProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <form {...attributes} data-queue-item-compose="" mix={[composeStyle, mix]} />
  }
}
