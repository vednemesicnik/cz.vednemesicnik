import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'

import { googleCredentials } from '../../auth/environment.server.ts'
import {
  EDITOR_SESSION_KEY,
  SIGN_IN_ERROR_KEY,
  SIGNED_OUT_AT_KEY,
} from '../../auth/session.server.ts'
import { formatTime, now } from '../../domain/dates.ts'
import { organisationName } from '../../domain/invoice.ts'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { QuestionSurface } from '../../ui/question-surface/component.tsx'
import { signOutQuestion } from '../../ui/sign-out-question.tsx'
import { SignInPage } from './sign-in-page.tsx'

export default createController(routes.auth, {
  actions: {
    signIn(context) {
      let session = context.get(Session)

      // Flash: read once, then gone, so a refusal message does not stick around
      // after a later successful sign-in.
      let error = session?.get(SIGN_IN_ERROR_KEY)
      session?.unset(SIGN_IN_ERROR_KEY)

      // The same read-once, for the clock in the "Jste odhlášeni" eyebrow. A refresh keeps
      // the state and loses the time, which is the honest way for a one-shot value to fade:
      // better no clock than a stale one claiming you left an hour after you did.
      let signedOutAt = session?.get(SIGNED_OUT_AT_KEY)
      session?.unset(SIGNED_OUT_AT_KEY)

      return context.render(
        <SignInPage
          error={typeof error === 'string' ? error : undefined}
          googleConfigured={googleCredentials() !== null}
          returnTo={context.url.searchParams.get('returnTo') ?? undefined}
          signedOut={context.url.searchParams.get('signedout') === '1'}
          // Formatted here rather than on the page: the value came out of a session as
          // text, so the parse can fail, and an unreadable timestamp is the controller's
          // problem — the page should be handed a string to show or nothing at all.
          signedOutAt={
            typeof signedOutAt === 'string' ? (formatTime(signedOutAt) ?? undefined) : undefined
          }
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
      let session = context.get(Session)
      session?.unset(EDITOR_SESSION_KEY)
      // A new session id on the way out, so the old one cannot be replayed.
      session?.regenerateId(true)
      // After the rotation: the flash survives it either way, and writing it here says
      // plainly which session the message belongs to — the empty one the person leaves on.
      session?.flash(SIGNED_OUT_AT_KEY, now().toString())

      return redirect(`${routes.auth.signIn.href()}?signedout=1`, 303)
    },
  },
})
