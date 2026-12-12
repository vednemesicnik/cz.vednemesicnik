import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/** What the group's `MeetingGroupTitle` reads: the id the group is named by. */
export type MeetingGroupContext = { titleId: string }

/* A heading, then its box 12 px under it (`11a`). */
const groupStyle = css({ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 })

/**
 * One group of the overview (`11a`): _Čeká na vás_, _Hledá se termín_ or _Potvrzené_, named by
 * its `MeetingGroupTitle`, with its `MeetingRows` under it.
 */
export function MeetingGroup(handle: Handle<{ children?: RemixNode }, MeetingGroupContext>) {
  let titleId = `meeting-group-title-${handle.id}`

  return () => {
    handle.context.set({ titleId })
    return (
      <section aria-labelledby={titleId} mix={groupStyle}>
        {handle.props.children}
      </section>
    )
  }
}
