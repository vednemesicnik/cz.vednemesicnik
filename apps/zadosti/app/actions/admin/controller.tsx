import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { localPath } from '@vednemesicnik/server-kit/sign-in/local-path.ts'
import { signOut } from '@vednemesicnik/server-kit/sign-in/sign-out.server.ts'

import {
  ADMINISTRATOR_SESSION_KEY,
  type ChooseAccountCookie,
  REFUSED_EMAIL_SESSION_KEY,
  SIGNED_OUT_AT_SESSION_KEY,
  type SignedInUntilCookie,
} from '../../auth/session.server.ts'
import { SIGN_IN_ERRORS } from '../../auth/sign-in.ts'
import type { RequestStore } from '../../data/requests.server.ts'
import { atTime, parseStamp } from '../../domain/time.ts'
import { requireAdministrator } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { SettingsPage } from './settings-page.tsx'
import { SignInPage } from './sign-in-page.tsx'

export type AdminControllerDependencies = {
  /** The administrator and the notice address, from the deployment. */
  adminEmail: string
  chooseAccount: ChooseAccountCookie
  /** Without the `@`. */
  domain: string
  requests: RequestStore
  signedInUntil: SignedInUntilCookie
}

/**
 * The administration around the requests: `/admin` itself, the sign-in (`20a`), the sign-out and
 * Settings (`20f`). The requests have a controller of their own (`requests/controller.tsx`), and
 * so do Google's sign-in and its return (`google/controller.tsx`).
 */
export default function createAdminController({
  adminEmail,
  chooseAccount,
  domain,
  requests,
  signedInUntil,
}: AdminControllerDependencies) {
  return createController(routes.admin, {
    actions: {
      /* No page of its own: the list, which sends whoever is not signed in to the sign-in. */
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
          identityKeys: [ADMINISTRATOR_SESSION_KEY],
          signInPath: routes.admin.signIn.href(),
          signedInUntil,
          signedOutAtKey: SIGNED_OUT_AT_SESSION_KEY,
        })
      },

      settings: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let { waiting } = await requests.countByState()
          return context.render(
            <SettingsPage
              administrator={context.auth.identity}
              adminEmail={adminEmail}
              waiting={waiting}
            />,
          )
        },
      },
    },
  })
}
