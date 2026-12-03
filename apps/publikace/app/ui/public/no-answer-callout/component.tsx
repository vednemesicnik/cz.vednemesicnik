import type { Handle, RemixNode } from 'remix/component'
import { css, ref } from 'remix/component'

import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { NO_ANSWER_ATTRIBUTE } from '../page-change.ts'

export type NoAnswerCalloutProps = {
  /**
   * Counts the sends of the page that got no answer, `null` while none stands. Each new count
   * draws the Callout anew, so a screen reader announces a second failure as it did the first.
   */
  attempt: number | null
  /** The Callout's title, its sentence and the action that sends the form again. */
  children?: RemixNode
}

/* Empty, the region would take the gap of the form's column. */
const regionStyle = css({ '&:empty': { display: 'none' } })

/**
 * Put on the server's message above a link page's form: it steps aside while the page says that a
 * later send got no answer, since one message above the form speaks of the last attempt (`20c`).
 * A warning the page opened with stays.
 */
export const replacedByNoAnswerStyle = css({
  [`:root:has([${NO_ANSWER_ATTRIBUTE}]) &`]: { display: 'none' },
})

/**
 * The message of a link page whose send got no answer (`20c`, `21d`): an error Callout in an alert
 * region inside the form, so its action is one more submit button of the same form. Focus goes to
 * the region with each new count, which scrolls it into view, as after every failed send.
 */
export function NoAnswerCallout(handle: Handle<NoAnswerCalloutProps>) {
  let region: HTMLElement | null = null
  let shownAttempt: number | null = null

  return () => {
    let { attempt, children } = handle.props
    if (attempt !== shownAttempt) {
      shownAttempt = attempt
      if (attempt !== null) handle.queueTask(() => region?.focus())
    }

    return (
      <div
        mix={[
          regionStyle,
          ref((node) => {
            region = node as HTMLElement
          }),
        ]}
        role="alert"
        tabIndex={-1}
        {...(attempt === null ? {} : { [NO_ANSWER_ATTRIBUTE]: '' })}
      >
        {attempt === null ? null : (
          <Callout key={attempt} tone="error">
            {children}
          </Callout>
        )}
      </div>
    )
  }
}
