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
import { readSignInError, signInMessage } from '../../auth/sign-in.ts'
import { organisationName } from '../../domain/invoice.ts'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { QuestionSurface } from '../../ui/question-surface/component.tsx'
import { signOutQuestion } from '../../ui/sign-out-question.tsx'
import { SignInPage } from './sign-in-page.tsx'

export type SignInOut = {
  chooseAccount: ChooseAccountCookie
  /** The Workspace domain, without the `@`. */
  domain: string
  /** False outside production without a Google client, when nobody can sign in. */
  isGoogleConfigured: boolean
  signedInUntil: SignedInUntilCookie
}

export default function createAuthController({
  chooseAccount,
  domain,
  isGoogleConfigured,
  signedInUntil,
}: SignInOut) {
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
          return redirect(redirectTo ?? routes.invoices.index.href(), 303)
        }

        let session = context.get(Session)
        let refusedEmail = session.get(REFUSED_EMAIL_SESSION_KEY)
        // Flashed, so a refresh keeps the state and loses the time: better none than a stale one.
        let signedOutAt = parseStamp(session.get(SIGNED_OUT_AT_SESSION_KEY))

        return context.render(
          <SignInPage
            error={
              error === undefined
                ? undefined
                : signInMessage(error, {
                    domain,
                    refusedEmail: typeof refusedEmail === 'string' ? refusedEmail : undefined,
                  })
            }
            isGoogleConfigured={isGoogleConfigured}
            isSignedOut={params.get('signed-out') === '1'}
            redirectTo={redirectTo}
            signedOutAt={signedOutAt === null ? undefined : atTime(signedOutAt)}
          />,
        )
      },

      /**
       * The question leaving asks, at the address its answer posts to.
       *
       * `10a` (90 Adresy a routování) gives leaving its own path, and this is the page a browser
       * running no script reaches there. **No trail above it:** signing out belongs to no screen —
       * the panel offers it on all of them — so a crumb would have to name one and would name the
       * wrong one as often as not. Staying signed in comes back to the invoices, which is where
       * the app opens.
       *
       * Nobody signed in has nothing to be asked, so the sign-in screen answers instead.
       */
      async askSignOut(context) {
        /* `ok` and not a null check: this controller carries no `requireEditor()`, because
           `signIn` has to answer a stranger, so the auth state here is the union. */
        if (!context.auth.ok) return redirect(routes.auth.signIn.href(), 303)
        let editor = context.auth.identity

        let settings = await context.get(Repository).getSettings()

        return context.render(
          <QuestionSurface
            closeHref={routes.invoices.index.href()}
            editor={editor}
            orgName={organisationName(settings)}
            question={signOutQuestion(editor)}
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
