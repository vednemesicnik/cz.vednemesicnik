import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { Session } from 'remix/session'
import { forgetSignInEnd } from '@vednemesicnik/server-kit/sign-in/cookies.ts'

import {
  PERSON_SESSION_KEY,
  SIGNED_OUT_AT_SESSION_KEY,
  type SignedInUntilCookie,
} from '../auth/session.server.ts'
import { now, stamp } from '../domain/time.ts'
import { routes } from '../routes.ts'

/**
 * _Odhlásit se_: leaves without asking, onto the signed-out card. The id is rotated, so the old
 * one cannot be replayed, and its row goes with it; the marker goes too, so the next visit is not
 * mistaken for an expiry.
 */
export function createSignOutAction({ signedInUntil }: { signedInUntil: SignedInUntilCookie }) {
  return createAction(routes.signOut, async (context) => {
    let session = context.get(Session)
    session.unset(PERSON_SESSION_KEY)
    session.regenerateId(true)
    session.flash(SIGNED_OUT_AT_SESSION_KEY, stamp(now()))

    let response = redirect(`${routes.signIn.href()}?signed-out=1`, 303)
    response.headers.append('Set-Cookie', await forgetSignInEnd(signedInUntil))
    return response
  })
}
