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

/** A guest link's path with the token left out, as the request log writes it. */
export const GUEST_LINK_PATH = /^(\/m\/[^/]+\/i\/)[^/?#]+/

/**
 * A meeting's open link, `/m/{key}/o/{token}`, absolute (`17b`). The request log never writes
 * the token.
 */
export function sharedLink(origin: string, key: string, token: string): string {
  return new URL(routes.meetings.sharedForm.href({ key, token }), origin).href
}

/** The open link's form (`17c`), which a visitor sends from the link's own address. */
export const SHARED_FORM_PATH = /^\/m\/[A-Za-z0-9_-]{1,64}\/o\/[A-Za-z0-9_-]{43}$/

/** An open link's path with the token left out, as the request log writes it. */
export const SHARED_LINK_PATH = /^(\/m\/[^/]+\/o\/)[^/?#]+/
