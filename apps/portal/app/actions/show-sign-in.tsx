import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { Session } from 'remix/session'
import { localPath } from '@vednemesicnik/server-kit/sign-in/local-path.ts'

import { SIGNED_OUT_AT_SESSION_KEY } from '../auth/session.server.ts'
import { DOMAIN_SIGN_IN_ERRORS } from '@vednemesicnik/server-kit/sign-in/domain-decision.ts'
import { atTime, parseStamp } from '../domain/time.ts'
import { routes } from '../routes.ts'
import { SignInPage } from './sign-in-page.tsx'

/**
 * `/sign-in` (`10a`): the card, with a refusal after `?error=`, or the signed-out card after
 * _Odhlásit se_. Somebody already in goes on, unless there is a refusal to read.
 */
export function createShowSignInAction({ domain }: { domain: string }) {
  return createAction(routes.signIn, (context) => {
    let params = context.url.searchParams
    let redirectTo = localPath(params.get('redirectTo'))
    let errorParam = params.get('error')
    let error = DOMAIN_SIGN_IN_ERRORS.find((code) => code === errorParam)
    let isSignedOut = params.get('signed-out') === '1'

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
  })
}
