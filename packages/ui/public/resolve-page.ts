import { defaultResolveFrame, type RunInit } from 'remix/component'

import { isFailureSaid } from './page-change-failures.ts'

type ResolveFrame = NonNullable<RunInit['resolveFrame']>

/**
 * Set on the apps' own error page, so that the browser tells it from the page of a proxy between
 * them, which has neither the app's look nor its way on.
 */
export const ERROR_PAGE_HEADER = 'X-Error-Page'

/**
 * Whether a page change the server answered with the app's error page shows it in place of the
 * page on screen.
 *
 * A page opened by a person shows it. A form's send shows it only where nothing on the page says
 * the failure, because the page that says it keeps what the person has written. A reload in the
 * background, which no navigation started, never takes away the page being read.
 */
export function isErrorPageShown(change: {
  /** Whether the page on screen says itself that a send failed. */
  isFailureSaid: boolean
  /** Whether a navigation asked for the page, not a script's reload. */
  isNavigation: boolean
  method: string | undefined
}): boolean {
  if (!change.isNavigation) return false
  let isWrite = !['get', 'head'].includes((change.method ?? 'get').toLowerCase())
  return !isWrite || !change.isFailureSaid
}

/**
 * The browser runtime's `resolveFrame` in every Remix app: Remix's own, except that the app's
 * error page is shown or refused by `isErrorPageShown()`. Remix's own would refuse each 5xx,
 * leaving the old page under the new address, and show each 4xx, whatever it takes away.
 */
export const resolvePage: ResolveFrame = async (src, options) => {
  let errorPage: Response | undefined
  let resolved = defaultResolveFrame(src, options, {
    async fetch(url, init) {
      let answer = await fetch(url, init)
      if (answer.headers.has(ERROR_PAGE_HEADER)) errorPage = answer
      return answer
    },
  })
  try {
    let page = await resolved
    if (errorPage === undefined) return page
  } catch (error) {
    if (errorPage === undefined) throw error
  }
  let isShown = isErrorPageShown({
    isFailureSaid: isFailureSaid(),
    isNavigation: options?.navigationType !== undefined,
    method: options?.method,
  })
  if (!isShown) throw new Error(`The page change was answered with ${errorPage.status}.`)
  return errorPage
}
