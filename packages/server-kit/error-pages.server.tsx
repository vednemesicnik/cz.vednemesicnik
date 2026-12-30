import { renderToString } from 'remix/component/server'

import type { DocumentAssets } from '@vednemesicnik/ui/document/component.tsx'
import {
  ErrorPage,
  type ErrorPageStatus,
  type PageFailure,
  type WayOn,
} from '@vednemesicnik/ui/error-page/component.tsx'
import { ERROR_PAGE_HEADER } from '@vednemesicnik/ui/public/resolve-page.ts'

import { answeredText } from './answered-text.ts'
import { REFERRER_POLICY } from './middleware/referrer-policy.ts'
import type { ReportError } from './report.ts'

/*
 * The one place around an app's router that gives a person the error page. The routes
 * answer a refusal with a bare `Not Found` or `Forbidden` and know nothing of the page; what they
 * draw themselves passes through untouched.
 */

export type ErrorPagesOptions = {
  /** The app's router. */
  answer: (request: Request) => Promise<Response>
  appName: string
  assets: DocumentAssets
  reportError: ReportError
  /**
   * Where the page sends the person, by the address, the status and whether a form was sent, and
   * nothing else: it is asked after the database or the session may have failed, and outside the
   * router.
   */
  wayOn: (failure: PageFailure) => WayOn
}

const REFUSALS: ReadonlySet<number> = new Set([403, 404, 405])

/** A 422 is a rule's refusal of a sent form; an opened address has no form to go back to. */
function isRefusal(status: number, isWrite: boolean): status is Exclude<ErrorPageStatus, 500> {
  return REFUSALS.has(status) || (status === 422 && isWrite)
}

function isWriteOf(request: Request): boolean {
  return !['GET', 'HEAD'].includes(request.method)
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

/* What describes the bare line itself. `Content-Security-Policy` is not among them: it is the page's. */
const BODY_HEADERS = new Set([
  'content-disposition',
  'content-encoding',
  'content-language',
  'content-length',
  'content-range',
  'content-type',
])

/** The bare answer's headers (`Allow`, `Set-Cookie`, `X-Robots-Tag`) without its body's own. */
function pageHeaders(bare: Response): Headers {
  let headers = new Headers()
  for (let [name, value] of bare.headers) {
    if (!BODY_HEADERS.has(name)) headers.append(name, value)
  }
  if (!headers.has(REFERRER_POLICY.name)) headers.set(REFERRER_POLICY.name, REFERRER_POLICY.value)
  headers.set('Cache-Control', 'no-store')
  headers.set('Content-Type', 'text/html; charset=utf-8')
  headers.set(ERROR_PAGE_HEADER, '1')
  return headers
}

/**
 * Wraps an app's router so that a person gets the error page where the app answers a bare 403,
 * 404 or 405, and where it throws. A script, another app and an asset keep the bare answer.
 *
 * A bare 422 to a sent form is a rule of the app that refused it: its body is the rule's sentence
 * as the person reads it, which the page says. The page sends the person back to what they filled
 * in, so a form with a field to fill whose rule may end so is sent as a whole page
 * (`data-rmx-document`): a step back within the page draws it empty.
 *
 * An error is logged and reported as `request`, whoever asked; a request the browser gave up on is
 * neither. A page that cannot be drawn is reported and leaves the bare answer.
 *
 * @returns The app's `fetch`.
 */
export function answerWithErrorPages(
  options: ErrorPagesOptions,
): (request: Request) => Promise<Response> {
  let { answer, appName, assets, reportError, wayOn } = options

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
      let sentence = status === 422 ? (await answeredText(bare)).trim() : ''
      let failure: PageFailure = {
        isWrite: isWriteOf(request),
        refusal: sentence === '' ? undefined : sentence,
        status,
        url: new URL(request.url),
      }
      let html = await renderToString(
        <ErrorPage appName={appName} assets={assets} failure={failure} wayOn={wayOn(failure)} />,
      )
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
    return isRefusal(status, isWriteOf(request)) && isBareText(response)
      ? asPage(request, response, status)
      : response
  }
}
