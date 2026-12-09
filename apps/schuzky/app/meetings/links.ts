import { routes } from '../routes.ts'

/** A meeting's page, absolute, as an e-mail carries it. */
export function meetingLink(origin: string, key: string): string {
  return new URL(routes.meetings.show.href({ key }), origin).href
}

/**
 * A guest's personal link to one meeting, `/m/{key}/i/{token}`, absolute. Opening it is #1352's;
 * the request log never writes the token (`app/middleware/request-log.server.ts`).
 */
export function guestLink(origin: string, key: string, token: string): string {
  return new URL(`${routes.meetings.show.href({ key })}/i/${token}`, origin).href
}

/** A guest link's path with the token left out, as the request log writes it. */
export const GUEST_LINK_PATH = /^(\/m\/[^/]+\/i\/)[^/?#]+/
