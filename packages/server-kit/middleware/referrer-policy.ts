import type { Middleware } from 'remix/router'

/** The header's name and the value every page of an app sends unless it has a stricter one. */
export const REFERRER_POLICY = { name: 'Referrer-Policy', value: 'same-origin' } as const

/**
 * Sends `Referrer-Policy: same-origin` with every answer, so a site a page links to never learns
 * the page's address. An answer that sets the header itself keeps its own. It goes outermost under
 * the request log, so that a redirect and a refusal have it too; the error page of what the router
 * let through sets the same (`error-pages.server.tsx`).
 */
export function referrerPolicy(): Middleware {
  return async (_context, next) => {
    let response = await next()
    if (response.headers.has(REFERRER_POLICY.name)) return response
    // A copy, since the headers of a `Response.redirect()` cannot be written to.
    let headers = new Headers(response.headers)
    headers.set(REFERRER_POLICY.name, REFERRER_POLICY.value)
    let { status, statusText } = response
    return new Response(response.body, { headers, status, statusText })
  }
}
