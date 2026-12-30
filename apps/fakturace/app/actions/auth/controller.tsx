import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { atTime } from '@vednemesicnik/server-kit/prague-time.ts'
import { localPath } from '@vednemesicnik/server-kit/sign-in/local-path.ts'
import { signOut } from '@vednemesicnik/server-kit/sign-in/sign-out.server.ts'
import { parseStamp } from '@vednemesicnik/server-kit/stamp.ts'

import {
  type ChooseAccountCookie,
  EDITOR_SESSION_KEY,
  REFUSED_EMAIL_SESSION_KEY,
  SIGNED_OUT_AT_SESSION_KEY,
  type SignedInUntilCookie,
} from '../../auth/session.server.ts'
import { readSignInError } from '../../auth/sign-in.ts'
import { routes } from '../../routes.ts'
import { SignInPage } from './sign-in-page.tsx'

export type SignInOut = {
  chooseAccount: ChooseAccountCookie
  /** The Workspace domain, without the `@`. */
  domain: string
  signedInUntil: SignedInUntilCookie
}

export default function createAuthController({ chooseAccount, domain, signedInUntil }: SignInOut) {
  return createController(routes.auth, {
    actions: {
      /**
       * The way in, with a refusal after `?error=`, or the page after signing out. Somebody already
       * in goes on, unless there is a refusal to read.
       */
      signIn(context) {
        let params = context.url.searchParams
        let redirectTo = localPath(params.get('redirectTo'))
        let error = readSignInError(params.get('error'))

        if (context.auth.ok && error === undefined) {
          return redirect(redirectTo ?? routes.home.href(), 303)
        }

        let session = context.get(Session)
        let refusedEmail = session.get(REFUSED_EMAIL_SESSION_KEY)
        // Flashed, so a refresh keeps the state and loses the time: better none than a stale one.
        let signedOutAt = parseStamp(session.get(SIGNED_OUT_AT_SESSION_KEY))

        return context.render(
          <SignInPage
            domain={domain}
            error={error}
            isSignedOut={params.get('signed-out') === '1'}
            redirectTo={redirectTo}
            refusedEmail={typeof refusedEmail === 'string' ? refusedEmail : undefined}
            signedOutAt={signedOutAt === null ? undefined : atTime(signedOutAt)}
          />,
        )
      },

      signOut(context) {
        return signOut(context, {
          chooseAccount,
          identityKeys: [EDITOR_SESSION_KEY, REFUSED_EMAIL_SESSION_KEY],
          signInPath: routes.auth.signIn.href(),
          signedInUntil,
          signedOutAtKey: SIGNED_OUT_AT_SESSION_KEY,
        })
      },
    },
  })
}
