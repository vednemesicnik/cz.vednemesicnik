import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type TaskCardDueProps = {
  children?: RemixNode
  /** The day has passed. The words have to say so too, since the ink alone tells not everybody. */
  isLate?: boolean
}

/* The design system's `.vdm-taskcard__due--late`; a day still ahead is plain. */
const dueStyle = css({
  '&[data-late]': {
    color: 'var(--state-problem-text)',
    fontWeight: 'var(--font-weight-semibold)',
  },
})

/** The day a task is due by, or was finished on, in a `TaskCardMeta`. */
export function TaskCardDue(handle: Handle<TaskCardDueProps>) {
  return () => {
    let { children, isLate = false } = handle.props
    return (
      <span data-late={isLate ? '' : undefined} mix={dueStyle}>
        {children}
      </span>
    )
  }
}
