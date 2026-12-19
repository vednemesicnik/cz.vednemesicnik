import { createAction } from 'remix/router'
import { signOut } from '@vednemesicnik/server-kit/sign-in/sign-out.server.ts'

import {
  type ChooseAccountCookie,
  PERSON_SESSION_KEY,
  SIGNED_OUT_AT_SESSION_KEY,
  type SignedInUntilCookie,
} from '../auth/session.server.ts'
import { routes } from '../routes.ts'

/** _Odhlásit se_: leaves without asking, onto the signed-out card. */
export function createSignOutAction({
  chooseAccount,
  signedInUntil,
}: {
  chooseAccount: ChooseAccountCookie
  signedInUntil: SignedInUntilCookie
}) {
  return createAction(routes.signOut, (context) =>
    signOut(context, {
      chooseAccount,
      identityKeys: [PERSON_SESSION_KEY],
      signInPath: routes.signIn.href(),
      signedInUntil,
      signedOutAtKey: SIGNED_OUT_AT_SESSION_KEY,
    }),
  )
}
