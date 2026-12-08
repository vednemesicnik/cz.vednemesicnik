import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type QueueProps = Omit<Props<'ol'>, 'class'>

/* The design system's `.vdm-queue`. */
const queueStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '16px',
  listStyle: 'none',
  margin: 0,
  padding: 0,
})

/**
 * The design system's queue: the messages that wait for a person's decision, one `QueueItem`
 * each, in the order the page gives them. Its attributes reach the `<ol>` as they are.
 */
export function Queue(handle: Handle<QueueProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <ol {...attributes} data-queue="" mix={[queueStyle, mix]} />
  }
}
