// Imported by the host's instrument.server.ts at the repository root, which Node runs by
// type stripping and ahead of the app bundle: keep it free of path aliases and runtime imports.

import type { ErrorEvent } from '@sentry/react-router'

const SECRET_HEADERS = new Set(['authorization', 'cookie', 'x-origin-secret'])
const REFERER_HEADER = 'referer'
const BREADCRUMB_URL_FIELDS = ['url', 'from', 'to']
const BREADCRUMB_QUERY_FIELDS = ['http.query', 'http.fragment']

// Only its pathname is read back; it lets a path without a host be parsed.
const PLACEHOLDER_ORIGIN = 'http://host.test'

const decodeSegment = (segment: string) => {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/**
 * Cuts the key out of a path of a link that lets in whoever holds it, wherever in
 * the path the link stands. The apps' requests pass through the web's process:
 * Publikace's shared link `/l/{key}/…`, Schůzky's guest link `/m/{key}/i/{token}`
 * and open link `/m/{key}/o/{token}`, whose meeting key alone lets nobody in.
 * Segments are compared decoded, as the apps' router matches them. A new link with
 * a key in its path belongs here as well as in its app's request log.
 */
const removeLinkKeys = (path: string) => {
  const segments = path.split('/')
  const names = segments.map(decodeSegment)

  return segments
    .map((segment, index) => {
      const parent = names[index - 1]
      const isSharedLinkKey = parent === 'l'
      const isMeetingLinkToken =
        names[index - 3] === 'm' && (parent === 'i' || parent === 'o')

      return segment !== '' && (isSharedLinkKey || isMeetingLinkToken)
        ? '…'
        : segment
    })
    .join('/')
}

const parseAddress = (address: string) => {
  try {
    return new URL(address, PLACEHOLDER_ORIGIN)
  } catch {
    return null
  }
}

/**
 * Cuts the query, the fragment and a link's key out of an address. The SDK reports
 * an address as it was typed, while the apps get it resolved, without dot segments
 * and with `\` as `/`: a link is looked for in the resolved form too, and an address
 * without one stays as it was typed.
 */
const removeSecretsFromUrl = (url: string) => {
  const address = url.split(/[?#]/, 1)[0]
  const resolved = parseAddress(address)

  if (resolved) {
    const { href, pathname } = resolved
    const scrubbedPath = removeLinkKeys(pathname)

    if (scrubbedPath !== pathname) {
      const beforePath = href.slice(0, -pathname.length)
      return beforePath === PLACEHOLDER_ORIGIN
        ? scrubbedPath
        : beforePath + scrubbedPath
    }
  }

  return removeLinkKeys(address)
}

const METHOD = /^[A-Z]+ /

const removeSecretsFromTransaction = (transaction: string) => {
  const [method = ''] = METHOD.exec(transaction) ?? []

  return method + removeSecretsFromUrl(transaction.slice(method.length))
}

/**
 * Removes what must not reach Sentry from an event: request bodies (typed
 * passwords, application data), cookies and secret headers, every query string,
 * because sign-in links and OAuth callbacks carry live tokens in theirs, and the
 * key of a link that lets in whoever holds it. A console breadcrumb keeps its line,
 * so what an app logs has to leave the keys out by itself.
 */
export const scrubSentryEvent = (event: ErrorEvent): ErrorEvent => {
  const { breadcrumbs, request } = event

  // The SDK names every incoming request's scope `METHOD /path`, tracing or not.
  if (event.transaction)
    event.transaction = removeSecretsFromTransaction(event.transaction)

  if (request) {
    delete request.cookies
    delete request.data
    delete request.query_string

    if (request.url) request.url = removeSecretsFromUrl(request.url)

    for (const [name, value] of Object.entries(request.headers ?? {})) {
      const lowerCaseName = name.toLowerCase()

      if (SECRET_HEADERS.has(lowerCaseName)) {
        delete request.headers?.[name]
      } else if (lowerCaseName === REFERER_HEADER && request.headers) {
        request.headers[name] = removeSecretsFromUrl(value)
      }
    }
  }

  for (const { data } of breadcrumbs ?? []) {
    if (!data) continue

    for (const field of BREADCRUMB_QUERY_FIELDS) delete data[field]

    for (const field of BREADCRUMB_URL_FIELDS) {
      const value = data[field]
      if (typeof value === 'string') data[field] = removeSecretsFromUrl(value)
    }
  }

  return event
}
