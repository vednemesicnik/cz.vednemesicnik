import { type SharedLinkEnd, SharedLinkEndedPage } from './guest-card-page.tsx'
import type { PageContext } from './page-context.ts'
import { sharedHeaders } from './shared-headers.ts'

/**
 * `17g`'s card, with the headers of every answer of the open link; from a confirmation e-mail
 * it says the vote did not count.
 */
export function sharedEnded(
  context: PageContext,
  ended: SharedLinkEnd,
  title: string,
  isFromEmail = false,
): Response {
  let page = <SharedLinkEndedPage ended={ended} isFromEmail={isFromEmail} title={title} />
  return context.render(page, {
    headers: sharedHeaders(),
    status: ended.reason === 'full' ? 409 : 410,
  })
}
