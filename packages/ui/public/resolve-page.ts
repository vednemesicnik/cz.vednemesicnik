import { defaultResolveFrame, type RunInit } from 'remix/component'

import { isFailureSaid } from './page-change-failures.ts'

type ResolveFrame = NonNullable<RunInit['resolveFrame']>

/**
 * Set on the apps' own 500 page, so that the browser tells it from the page of a proxy between
 * them, which has neither the app's look nor its way on.
 */
export const ERROR_PAGE_HEADER = 'X-Error-Page'

/**
 * Whether a page change the server answered with a 500 shows the error page in place of the page
 * on screen.
 *
 * A page opened by a person shows it. A form's send shows it only where nothing on the page says
 * the failure, because the page that says it keeps what the person has written. A reload in the
 * background, which no navigation started, never takes away the page being read.
 */
export function isErrorPageShown(change: {
  /** Whether the answer is the app's own error page. */
  isErrorPage: boolean
  /** Whether the page on screen says itself that a send failed. */
  isFailureSaid: boolean
  /** Whether a navigation asked for the page, not a script's reload. */
  isNavigation: boolean
  method: string | undefined
}): boolean {
  if (!change.isErrorPage || !change.isNavigation) return false
  let isWrite = !['get', 'head'].includes((change.method ?? 'get').toLowerCase())
  return !isWrite || !change.isFailureSaid
}

/**
 * The browser runtime's `resolveFrame` in every Remix app: Remix's own, which rejects each 5xx and
 * leaves the old page standing under the new address, except that the app's 500 page is shown
 * where `isErrorPageShown()` says so.
 */
export const resolvePage: ResolveFrame = async (src, options) => {
  let answer: Response | undefined
  try {
    return await defaultResolveFrame(src, options, {
      async fetch(url, init) {
        answer = await fetch(url, init)
        return answer
      },
    })
  } catch (error) {
    let isShown =
      answer !== undefined &&
      isErrorPageShown({
        isErrorPage: answer.headers.has(ERROR_PAGE_HEADER),
        isFailureSaid: isFailureSaid(),
        isNavigation: options?.navigationType !== undefined,
        method: options?.method,
      })
    if (answer !== undefined && isShown) return answer
    throw error
  }
}
