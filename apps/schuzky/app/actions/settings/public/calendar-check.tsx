import type { Handle } from 'remix/component'
import { clientEntry, css } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'

export type CalendarCheckProps = {
  csrfToken: string
  /** Where the check posts once the page stands. */
  href: string
  /**
   * New on every load of Settings. A client entry's `key` never reaches the browser, and a load the
   * runtime reconciles into this document only updates the island's props, so this is how the
   * island tells a new load from a render of the same one.
   */
  load: string
  /** The element with the calendar's name, which gets the one Google has now. */
  nameId: string
}

/** What the server says of the picked calendar; `null` for what it does not know. */
type Answer = {
  name: string | null
  notice: { text: string; tone: 'error' | 'warning' } | null
}

/* The empty region is still a child of the section's column, so it takes back the 12 px gap over
   it. Hidden, it would leave the accessibility tree and its notice might not be announced. */
const regionStyle = css({ '&:empty': { marginTop: '-12px' } })

/**
 * Asks Google, through the server, how the association's calendar stands (`16j`), once on every
 * load of Settings and after the page stands. A notice shows in a region a screen reader follows,
 * which is on the page from the start; a calendar that works, or a Google that does not answer,
 * shows nothing.
 *
 * Without the browser runtime nothing is asked.
 */
export const CalendarCheck = clientEntry(
  import.meta.url,
  function CalendarCheck(handle: Handle<CalendarCheckProps>) {
    let asked: string | null = null
    let notice: Answer['notice'] = null
    let pending: AbortController | null = null
    handle.signal.addEventListener('abort', () => pending?.abort())

    async function ask(props: CalendarCheckProps, signal: AbortSignal): Promise<void> {
      let body = new FormData()
      body.set('_csrf', props.csrfToken)
      let answer: Answer = { name: null, notice: null }
      try {
        let response = await fetch(props.href, { body, method: 'POST', redirect: 'error', signal })
        if (response.ok) answer = (await response.json()) as Answer
      } catch {
        /* A check that failed says nothing about the calendar. */
      }
      if (signal.aborted) return
      let name = document.getElementById(props.nameId)
      if (name !== null && answer.name !== null) name.textContent = answer.name
      notice = answer.notice
      handle.update()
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
