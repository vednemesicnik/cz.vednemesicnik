import type { Handle } from 'remix/component'
import { clientEntry, css } from 'remix/component'

import { Callout } from '../callout/component.tsx'

/** What the server answers a `NoticeCheck` with: at most one thing to mend. */
export type NoticeAnswer = {
  /** What the service calls the value now, for a check with a `nameId`; `null` when it did not say. */
  name?: string | null
  notice: { text: string; tone: 'error' | 'warning' } | null
}

export type NoticeCheckProps = {
  csrfToken: string
  /** Where the check posts once the page stands. It answers with a `NoticeAnswer`. */
  href: string
  /**
   * New on every load of the page. A client entry's `key` never reaches the browser, and a load the
   * runtime reconciles into this document only updates the island's props, so this is how the
   * island tells a new load from a render of the same one.
   */
  load: string
  /** The element with the value's name, which gets the one the service has now. */
  nameId?: string
}

/* The empty region is still a child of the section's column, so it takes back the 12 px gap over
   it. Hidden, it would leave the accessibility tree and its notice might not be announced. */
const regionStyle = css({ '&:empty': { marginTop: '-12px' } })

/**
 * Asks, through the server, how something outside the app stands, once on every load and after the
 * page stands, so the page never waits for a service. What is to be mended shows as a `Callout`
 * under the row it is about, in a region a screen reader follows, which is on the page from the
 * start; what is in order, or a service that does not answer, shows nothing. Stands in a
 * `DetailSection`.
 *
 * Without the browser runtime nothing is asked.
 */
export const NoticeCheck = clientEntry(
  import.meta.url,
  function NoticeCheck(handle: Handle<NoticeCheckProps>) {
    let asked: string | null = null
    let notice: NoticeAnswer['notice'] = null
    let pending: AbortController | null = null
    handle.signal.addEventListener('abort', () => pending?.abort())

    async function ask(props: NoticeCheckProps, signal: AbortSignal): Promise<void> {
      let body = new FormData()
      body.set('_csrf', props.csrfToken)
      let answer: NoticeAnswer = { notice: null }
      try {
        let response = await fetch(props.href, { body, method: 'POST', redirect: 'error', signal })
        if (response.ok) answer = (await response.json()) as NoticeAnswer
      } catch {
        /* A check that failed says nothing. */
      }
      if (signal.aborted) return
      let name = props.nameId === undefined ? null : document.getElementById(props.nameId)
      if (name !== null && answer.name != null) name.textContent = answer.name
      notice = answer.notice
      void handle.update()
    }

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
      return (
        <div mix={regionStyle} role="status">
          {notice === null ? null : <Callout tone={notice.tone}>{notice.text}</Callout>}
        </div>
      )
    }
  },
)
