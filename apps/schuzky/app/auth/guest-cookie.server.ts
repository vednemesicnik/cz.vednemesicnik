import { createCookie } from 'remix/cookie'

import { type Environment, isProduction, sessionSecrets } from '../environment.server.ts'
import { routes } from '../routes.ts'

/**
 * The meeting cookie a personal link leaves (`10b`): `schuzky_guest`, signed, sent only under the
 * meeting's own path, holding the link's token itself. Every request checks the token again
 * against the link's hash, its revocation and the meeting's end, so a revoked or ended link closes
 * its cookie too, and a token of another kind (#1371) rides the same cookie.
 *
 * `Lax`, because the link is opened from an e-mail, a top-level navigation from another site.
 */
export function createGuestCookie(environment: Environment) {
  let cookie = createCookie('schuzky_guest', {
    httpOnly: true,
    sameSite: 'Lax',
    secrets: sessionSecrets(environment),
    secure: isProduction(environment),
  })

  return {
    /** The token the request brought for this meeting, or `null` for none or a forged one. */
    read(request: Request): Promise<string | null> {
      return cookie.parse(request.headers.get('Cookie'))
    },
    /** The `Set-Cookie` line that keeps `token` for the meeting `key` until `endsAt`. */
    serialize(key: string, token: string, endsAt: Temporal.Instant, at: Temporal.Instant) {
      let seconds = Math.ceil(endsAt.since(at).total({ unit: 'seconds' }))
      return cookie.serialize(token, {
        maxAge: Math.max(1, seconds),
        path: routes.meetings.show.href({ key }),
      })
    },
    /** The `Set-Cookie` line that forgets the meeting's cookie. */
    forget(key: string) {
      return cookie.serialize('', { maxAge: 0, path: routes.meetings.show.href({ key }) })
    },
  }
}

export type GuestCookie = ReturnType<typeof createGuestCookie>
