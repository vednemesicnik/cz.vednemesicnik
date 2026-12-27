import type { Handle } from 'remix/component'
import { clientEntry } from 'remix/component'

import { UNKNOWN_GROUP_ATTRIBUTE } from '../unknown-group-mark.ts'
import { unknownGroupsOf } from '../unknown-groups-of.ts'

export type UnknownGroupsCheckProps = {
  csrfToken: string
  /** Where the check posts once the page stands. */
  href: string
  /**
   * New on every load of Settings. A client entry's `key` never reaches the browser, and a load
   * the runtime reconciles into this document only updates the island's props, so this is how
   * the island tells a new load from a render of the same one.
   */
  load: string
}

/** Shows and hides the notes by the service's answer, and gives the text of those that show. */
function showNotes(unknownGroups: readonly unknown[]): string {
  let texts: string[] = []
  for (let note of document.querySelectorAll<HTMLElement>(`[${UNKNOWN_GROUP_ATTRIBUTE}]`)) {
    note.hidden = !unknownGroups.includes(note.getAttribute(UNKNOWN_GROUP_ATTRIBUTE))
    if (!note.hidden) texts.push(note.textContent.trim())
  }
  return texts.join(' ')
}

async function ask(
  props: UnknownGroupsCheckProps,
  signal: AbortSignal,
): Promise<readonly unknown[]> {
  let body = new FormData()
  body.set('_csrf', props.csrfToken)
  try {
    let response = await fetch(props.href, { body, method: 'POST', redirect: 'error', signal })
    return response.ok ? unknownGroupsOf(await response.json()) : []
  } catch {
    /* A check that failed says nothing about any group. */
    return []
  }
}

/**
 * Asks, through the server, which groups on a Settings page the membership service does not know,
 * once on every load and after the page stands, so the page never waits for the service. The page
 * draws a note under each group with `unknownGroupMark()`, hidden, and the answer only shows or hides
 * them: nothing reloads, and a toast the page opened with stays. A service that does not answer
 * shows nothing.
 *
 * A note that stops being hidden is not announced, so the island repeats the shown ones in a
 * region a screen reader follows, which is on the page from the start.
 *
 * Without the browser runtime nothing is asked, and no note shows.
 */
export const UnknownGroupsCheck = clientEntry(
  import.meta.url,
  function UnknownGroupsCheck(handle: Handle<UnknownGroupsCheckProps>) {
    let asked: string | null = null
    let pending: AbortController | null = null
    let shown = ''
    handle.signal.addEventListener('abort', () => pending?.abort())

    return () => {
      /* Asked after the render, which matches the server's markup and so hydrates without a
         mismatch; a check still on its way for an earlier load is dropped. */
      if (typeof document !== 'undefined' && handle.props.load !== asked) {
        asked = handle.props.load
        pending?.abort()
        let controller = new AbortController()
        pending = controller
        /* A copy: the runtime updates `handle.props` in place for the next load. */
        let props = { ...handle.props }
        handle.queueTask(async () => {
          let unknownGroups = await ask(props, controller.signal)
          if (controller.signal.aborted) return
          shown = showNotes(unknownGroups)
          void handle.update()
        })
      }
      return (
        <span class="vdm-sr-only" role="status">
          {shown}
        </span>
      )
    }
  },
)
