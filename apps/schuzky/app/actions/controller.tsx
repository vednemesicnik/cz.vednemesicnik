import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { forgetSignInEnd } from '@vednemesicnik/server-kit/sign-in/cookies.ts'
import { localPath } from '@vednemesicnik/server-kit/sign-in/local-path.ts'

import { canOrganise, ORGANISER_SESSION_KEY } from '../auth/organiser.server.ts'
import {
  SIGNED_OUT_AT_SESSION_KEY,
  type SignedInUntilCookie,
  USER_SESSION_KEY,
} from '../auth/session.server.ts'
import { SIGN_IN_ERRORS } from '../auth/sign-in.ts'
import { atTime, now, parseStamp, stamp } from '../domain/time.ts'
import { requireUser } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { takeToast } from '../ui/toast.server.ts'
import { PlaceholderPage } from './placeholder-page.tsx'
import { SignInPage } from './sign-in-page.tsx'

export type HomeControllerDependencies = {
  /** Without the `@`. */
  domain: string
  signedInUntil: SignedInUntilCookie
}

/**
 * `/`, the placeholder that stands where the meetings' overview will be, and the sign-in (`10a`)
 * and sign-out around it. Google's sign-in and its return have a controller of their own
 * (`google/controller.tsx`).
 */
export default function createHomeController({
  domain,
  signedInUntil,
}: HomeControllerDependencies) {
  return createController(routes, {
    actions: {
      home: {
        middleware: [requireUser()],
        async handler(context) {
          return context.render(
            <PlaceholderPage
              canOrganise={await canOrganise(context)}
              toast={takeToast(context)}
              user={context.auth.identity}
            />,
          )
        },
      },

      signIn(context) {
        let params = context.url.searchParams
        let redirectTo = localPath(params.get('redirectTo'))
        let errorParam = params.get('error')
        let error = SIGN_IN_ERRORS.find((code) => code === errorParam)
        let isSignedOut = params.get('signed-out') === '1'

        // Somebody already in has nothing to do here, unless there is a refusal to read.
        if (context.auth.ok && error === undefined) {
          return redirect(redirectTo ?? routes.home.href(), 303)
        }

        let signedOutAt = parseStamp(context.get(Session).get(SIGNED_OUT_AT_SESSION_KEY))
        return context.render(
          <SignInPage
            domain={domain}
            error={error}
            isSignedOut={isSignedOut}
            redirectTo={redirectTo}
            signedOutAt={signedOutAt === null ? undefined : atTime(signedOutAt)}
          />,
        )
      },

      /**
       * Leaves without asking, onto the signed-out card. The id is rotated, so the old one cannot
       * be replayed, and its row goes with it; the marker goes too, so the next visit is not
       * mistaken for an expiry.
       */
      async signOut(context) {
        let session = context.get(Session)
        session.unset(USER_SESSION_KEY)
        session.unset(ORGANISER_SESSION_KEY)
        session.regenerateId(true)
        session.flash(SIGNED_OUT_AT_SESSION_KEY, stamp(now()))

        let response = redirect(`${routes.signIn.href()}?signed-out=1`, 303)
        response.headers.append('Set-Cookie', await forgetSignInEnd(signedInUntil))
        return response
      },
    },
  })
}
