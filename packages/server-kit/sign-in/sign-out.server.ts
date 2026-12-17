import { redirect } from 'remix/response/redirect'
import type { RequestContext } from 'remix/router'
import { Session } from 'remix/session'

import { stamp } from '../stamp.ts'
import { forgetSignInEnd, type SignedInUntilCookie } from './cookies.ts'

/** What a sign-out needs of an app: its session keys, its marker and its sign-in page. */
export type SignOutOptions = {
  /** The keys that make the session somebody's: the identity and what the app keeps beside it. */
  identityKeys: readonly string[]
  now?: () => Temporal.Instant
  signInPath: string
  signedInUntil: SignedInUntilCookie
  /** The key flashed with the moment of the sign-out, for the sign-in page to say once. */
  signedOutAtKey: string
}

/**
 * _Odhlásit se_: leaves without asking, onto the sign-in page with `?signed-out=1`. The id is
 * rotated, so the old one cannot be replayed, and its row goes with it; the marker goes too, so
 * the next visit is not mistaken for an expiry.
 */
export async function signOut(
  context: RequestContext<any, any>,
  { identityKeys, now, signInPath, signedInUntil, signedOutAtKey }: SignOutOptions,
): Promise<Response> {
  let session = context.get(Session)
  if (session === undefined) throw new Error('signOut() runs behind the session middleware')
  for (let key of identityKeys) session.unset(key)
  session.regenerateId(true)
  session.flash(signedOutAtKey, stamp(now?.() ?? Temporal.Now.instant()))

  let response = redirect(`${signInPath}?signed-out=1`, 303)
  response.headers.append('Set-Cookie', await forgetSignInEnd(signedInUntil))
  return response
}
