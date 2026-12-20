import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { localPath } from '@vednemesicnik/server-kit/sign-in/local-path.ts'
import { signOut } from '@vednemesicnik/server-kit/sign-in/sign-out.server.ts'

import {
  type ChooseAccountCookie,
  PERSON_SESSION_KEY,
  REFUSED_EMAIL_SESSION_KEY,
  SIGNED_OUT_AT_SESSION_KEY,
  type SignedInUntilCookie,
} from '../../auth/session.server.ts'
import { SIGN_IN_ERRORS } from '../../auth/sign-in.ts'
import { atTime, parseStamp } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { SignInPage } from './sign-in-page.tsx'

export type AdminControllerDependencies = {
  chooseAccount: ChooseAccountCookie
  /** Without the `@`. */
  domain: string
  signedInUntil: SignedInUntilCookie
}

/**
 * The administration around the queues: the root itself, the sign-in (`20a`) and the sign-out. The
 * queues have a controller of their own (`requests/controller.tsx`), and so do Settings
 * (`settings/controller.tsx`) and Google's sign-in and its return (`google/controller.tsx`).
 */
export default function createAdminController({
  chooseAccount,
  domain,
  signedInUntil,
}: AdminControllerDependencies) {
  return createController(routes.admin, {
    actions: {
      /* No page of its own: the first queue, which sends whoever is not signed in to the sign-in. */
      index() {
        return redirect(routes.admin.requests.index.href(), 303)
      },

      signIn(context) {
        let params = context.url.searchParams
        let redirectTo = localPath(params.get('redirectTo'))
        let errorParam = params.get('error')
        let error = SIGN_IN_ERRORS.find((code) => code === errorParam)
        let isSignedOut = params.get('signed-out') === '1'

        // Somebody already in has nothing to do here, unless there is a refusal to read.
        if (context.auth.ok && error === undefined) {
          return redirect(redirectTo ?? routes.admin.requests.index.href(), 303)
        }

        let session = context.get(Session)
        let refusedEmail = session.get(REFUSED_EMAIL_SESSION_KEY)
        let signedOutAt = parseStamp(session.get(SIGNED_OUT_AT_SESSION_KEY))
        return context.render(
          <SignInPage
            domain={domain}
            error={error}
            redirectTo={redirectTo}
            refusedEmail={typeof refusedEmail === 'string' ? refusedEmail : undefined}
            isSignedOut={isSignedOut}
            signedOutAt={signedOutAt === null ? undefined : atTime(signedOutAt)}
          />,
        )
      },

      /* Leaves without asking, onto the signed-out state (`20u`). */
      signOut(context) {
        return signOut(context, {
          chooseAccount,
          identityKeys: [PERSON_SESSION_KEY],
          signInPath: routes.admin.signIn.href(),
          signedInUntil,
          signedOutAtKey: SIGNED_OUT_AT_SESSION_KEY,
        })
      },
    },
  })
}
