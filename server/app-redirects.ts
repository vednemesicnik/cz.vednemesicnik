// The hosts an app has left, each with the host it answers on now. Žádosti was Účty until
// #1585, and links to its old address are in e-mails already sent. Lower-case, as `URL` gives a
// hostname.

/** Each old host and its app's host now. */
export const APP_REDIRECTS: ReadonlyMap<string, string> = new Map([
  ['ucty.vednemesicnik.cz', 'zadosti.vednemesicnik.cz'],
  ['ucty.localhost', 'zadosti.localhost'],
])

/**
 * The permanent redirect of a request for a host an app has left: the same protocol, port, path
 * and query on the host it answers on now. 308 rather than 301, so a POST stays a POST.
 *
 * The target is always one of `redirects`' own values; the request only picks which.
 *
 * @param request The request as the host got it.
 * @param redirects Each old host and its new one.
 * @returns The redirect, or `undefined` when the request's host is not an old one.
 */
export function redirectFromOldHost(
  request: Request,
  redirects: ReadonlyMap<string, string>,
): Response | undefined {
  const url = new URL(request.url)
  const host = redirects.get(url.hostname)
  if (host === undefined) return undefined

  url.hostname = host
  return Response.redirect(url, 308)
}
