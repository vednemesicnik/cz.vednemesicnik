import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-taskcard__meta`. */
const metaStyle = css({
  alignItems: 'baseline',
  color: 'var(--text-secondary)',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: '12px',
  gap: '2px 10px',
  lineHeight: 1.45,
})

/**
 * The facts of a `TaskCard` in one line that wraps: `TaskCardNumber`, `TaskCardDue`, and a
 * `WaitingCount` with the word for a task that waits for somebody to take it.
 */
export function TaskCardMeta(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={metaStyle}>{handle.props.children}</div>
}
