import type { RemixNode } from 'remix/component'
import { renderToString } from 'remix/component/server'

import { ERROR_PAGE_HEADER } from '@vednemesicnik/ui/public/resolve-page.ts'

import type { ReportError } from './report.ts'

/*
 * The one place around an app's router that gives a person the error page. The routes
 * answer a refusal with a bare `Not Found` or `Forbidden` and know nothing of the page; what they
 * draw themselves passes through untouched.
 */

/** What the error page is told: nothing about the record or the person. */
export type PageFailure = {
  /** Whether a form was sent, so that what it wrote may or may not have been saved. */
  isWrite: boolean
  status: ErrorPageStatus
  url: URL
}

/** 405 is an address only a form is sent to, opened as a page. */
export type ErrorPageStatus = 403 | 404 | 405 | 500

export type ErrorPagesOptions = {
  /** The app's router. */
  answer: (request: Request) => Promise<Response>
  /**
   * Draws the app's error page. It must not read the database or the request's context: a 500 is
   * drawn after either may have failed, and outside the router.
   */
  errorPage: (failure: PageFailure) => RemixNode
  reportError: ReportError
}

const REFUSALS: ReadonlySet<number> = new Set([403, 404, 405])

function isRefusal(status: number): status is Exclude<ErrorPageStatus, 500> {
  return REFUSALS.has(status)
}

/**
 * Whether a person is opening a page or sending a form. The browser and its runtime both ask for
 * `text/html`; a script's `fetch` and another app's server take any type.
 */
function isForPerson(request: Request): boolean {
  return request.headers.get('Accept')?.toLowerCase().includes('text/html') ?? false
}

/** A body the router or a route wrote as a bare line, not a page or JSON. */
function isBareText(response: Response): boolean {
  return response.headers.get('Content-Type')?.toLowerCase().startsWith('text/plain') ?? false
}

/** The bare answer's headers (`Allow`, `Set-Cookie`, `X-Robots-Tag`) without its body's own. */
function pageHeaders(bare: Response): Headers {
  let headers = new Headers()
  for (let [name, value] of bare.headers) {
    if (!name.startsWith('content-')) headers.append(name, value)
  }
  headers.set('Cache-Control', 'no-store')
  headers.set('Content-Type', 'text/html; charset=utf-8')
  headers.set(ERROR_PAGE_HEADER, '1')
  return headers
}

/**
 * Wraps an app's router so that a person gets the error page where the app answers a bare 403,
 * 404 or 405, and where it throws. A script, another app and an asset keep the bare answer.
 *
 * An error is logged and reported as `request`, whoever asked; a request the browser gave up on is
 * neither. A page that cannot be drawn is reported and leaves the bare answer.
 *
 * @returns The app's `fetch`.
 */
export function answerWithErrorPages(
  options: ErrorPagesOptions,
): (request: Request) => Promise<Response> {
  let { answer, errorPage, reportError } = options

  function report(error: unknown): void {
    console.error(error)
    reportError(error, 'request')
  }

  async function asPage(
    request: Request,
    bare: Response,
    status: ErrorPageStatus,
  ): Promise<Response> {
    if (!isForPerson(request)) return bare
    try {
      let isWrite = !['GET', 'HEAD'].includes(request.method)
      let html = await renderToString(errorPage({ isWrite, status, url: new URL(request.url) }))
      let body = request.method === 'HEAD' ? null : `<!DOCTYPE html>${html}`
      return new Response(body, { headers: pageHeaders(bare), status })
    } catch (error) {
      report(error)
      return bare
    }
  }

  return async (request) => {
    let response: Response
    try {
      response = await answer(request)
    } catch (error) {
      let bare = new Response('Internal Server Error', { status: 500 })
      // A request the browser gave up on rejects with its own abort reason, which is noise.
      if (request.signal.aborted && error === request.signal.reason) return bare
      report(error)
      return asPage(request, bare, 500)
    }
    let { status } = response
    return isRefusal(status) && isBareText(response) ? asPage(request, response, status) : response
  }
}
