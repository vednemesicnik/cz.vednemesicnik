import { segmentsOf, withoutSegment } from '@vednemesicnik/server-kit/middleware/path-scope.ts'

import { routes } from '../routes.ts'

/** A meeting's page, absolute, as an e-mail carries it. */
export function meetingLink(origin: string, key: string): string {
  return new URL(routes.meetings.show.href({ key }), origin).href
}

/**
 * A guest's personal link to one meeting, `/m/{key}/i/{token}`, absolute. The request log never
 * writes the token (`app/middleware/request-log.server.ts`).
 */
export function guestLink(origin: string, key: string, token: string): string {
  return new URL(routes.meetings.openLink.href({ key, token }), origin).href
}

/**
 * A meeting's open link, `/m/{key}/o/{token}`, absolute (`17b`). The request log never writes
 * the token.
 */
export function sharedLink(origin: string, key: string, token: string): string {
  return new URL(routes.meetings.sharedForm.href({ key, token }), origin).href
}

/** The open link's form (`17c`), which a visitor sends from the link's own address. */
export const SHARED_FORM_PATH = /^\/m\/[A-Za-z0-9_-]{1,64}\/o\/[A-Za-z0-9_-]{43}$/

const TOKEN_POSITION = 4

/**
 * The path with a guest's or an open link's token replaced by `…`, as the request log writes it;
 * any other path as it is. The segments are read decoded, as the router matches them, so
 * `/m/{key}/%69/{token}` is a guest's link too. Sentry's events are scrubbed by the host's own list
 * of links (`apps/web/app/utils/sentry/scrub-sentry-event.ts`), which has to learn of a link whose
 * token stands elsewhere.
 */
export function withoutLinkToken(pathname: string): string {
  let [, meetings, , kind = ''] = segmentsOf(pathname)
  let isLink = meetings === 'm' && ['i', 'o'].includes(kind)
  return isLink ? withoutSegment(pathname, TOKEN_POSITION) : pathname
}
