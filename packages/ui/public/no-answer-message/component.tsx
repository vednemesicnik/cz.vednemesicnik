import type { Handle } from 'remix/component'
import { clientEntry } from 'remix/component'

import { NoAnswerCallout } from '../no-answer-callout/component.tsx'
import { watchSendsWithoutAnswer } from '../page-change-failures.ts'

export type NoAnswerMessageProps = {
  /**
   * What the page says when a send to a form's address got no answer: the form's `action` path
   * and the sentences, the step first. A send to an address none names gets the first.
   */
  messages: { action: string; text: string }[]
}

/**
 * The message of a server-drawn page whose form sent and got no answer (Žádosti's `10g`): an error
 * Callout where the server's messages stand, with no action of its own, since the form's button
 * stands right under it. It names the step for the form that was sent, takes focus with each new
 * failure and goes once a page stands. The server's messages from an earlier attempt step aside
 * for it through `replacedByNoAnswerStyle`. Without the browser runtime the browser shows its own
 * error page and this draws nothing.
 */
export const NoAnswerMessage = clientEntry(
  import.meta.url,
  function NoAnswerMessage(handle: Handle<NoAnswerMessageProps>) {
    let attempt: number | null = null
    let count = 0
    let text = ''

    if (typeof window !== 'undefined') {
      watchSendsWithoutAnswer(handle.signal, (isWithoutAnswer, to) => {
        if (!isWithoutAnswer) {
          if (attempt === null) return
          attempt = null
          handle.update()
          return
        }
        let { messages } = handle.props
        let path = to === null ? null : new URL(to, window.location.href).pathname
        text = (messages.find((message) => message.action === path) ?? messages[0])?.text ?? ''
        attempt = ++count
        handle.update()
      })
    }

    return () => (
      <NoAnswerCallout attempt={attempt}>{attempt === null ? null : text}</NoAnswerCallout>
    )
  },
)
