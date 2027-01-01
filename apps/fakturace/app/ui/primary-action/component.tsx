import type { Handle } from 'remix/component'

import { type AskedFrom, hrefFrom } from '../asked-from.ts'
import type { InvoiceLink } from '../invoice-actions.ts'
import { primaryButton } from '../public/button.ts'

/**
 * The one action the state is asking for, as the screen's primary button: on the invoice's page and
 * in the bar of its preview. Every one of them leads somewhere, to a question or to a screen.
 */
export function PrimaryActionButton(handle: Handle<{ action: InvoiceLink; from: AskedFrom }>) {
  return () => {
    let { action, from } = handle.props
    let isQuestion = action.asksFirst === true
    return (
      <a
        data-rmx-document={isQuestion ? true : undefined}
        href={isQuestion ? hrefFrom(action.href, from) : action.href}
        mix={primaryButton}
      >
        {action.label}
      </a>
    )
  }
}
