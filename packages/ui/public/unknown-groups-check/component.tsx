import type { Handle } from 'remix/component'
import { clientEntry } from 'remix/component'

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

/** The addresses in the server kit's `answerUnknownGroups()`; none in any other body. */
function unknownGroupsOf(body: unknown): readonly unknown[] {
  if (typeof body !== 'object' || body === null) return []
  let { unknownGroups } = body as Record<string, unknown>
  return Array.isArray(unknownGroups) ? unknownGroups : []
}

async function ask(props: UnknownGroupsCheckProps, signal: AbortSignal): Promise<void> {
  let body = new FormData()
  body.set('_csrf', props.csrfToken)
  let unknownGroups: readonly unknown[] = []
  try {
    let response = await fetch(props.href, { body, method: 'POST', redirect: 'error', signal })
    if (response.ok) unknownGroups = unknownGroupsOf(await response.json())
  } catch {
    /* A check that failed says nothing about any group. */
  }
  if (signal.aborted) return
  for (let note of document.querySelectorAll<HTMLElement>('[data-unknown-group]')) {
    note.hidden = !unknownGroups.includes(note.dataset.unknownGroup)
  }
}

/**
 * Asks, through the server, which groups on a Settings page the membership service does not know,
 * once on every load and after the page stands, so the page never waits for the service. The page
 * draws a note under each group with `unknownGroupMark()`, hidden, and the answer only shows or hides
 * them: nothing reloads, and a toast the page opened with stays. A service that does not answer
 * shows nothing.
 *
 * Without the browser runtime nothing is asked, and no note shows.
 */
export const UnknownGroupsCheck = clientEntry(
  import.meta.url,
  function UnknownGroupsCheck(handle: Handle<UnknownGroupsCheckProps>) {
    let asked: string | null = null
    let pending: AbortController | null = null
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
        handle.queueTask(() => {
          void ask(props, controller.signal)
        })
      }
      return null
    }
  },
)
