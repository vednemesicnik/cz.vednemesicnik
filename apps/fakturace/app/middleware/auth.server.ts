import { redirect } from 'remix/response/redirect'
import { auth, createSessionAuthScheme, requireAuth } from 'remix/middleware/auth'
import { Session } from 'remix/session'

import { createAuthorization } from '../auth/environment.server.ts'
import type { AuthorizationCheck, Editor } from '../auth/is-authorized.server.ts'
import {
  AUTHORIZATION_TTL_MS,
  EDITOR_SESSION_KEY,
  type StoredEditor,
} from '../auth/session.server.ts'
import { routes } from '../routes.ts'

/**
 * Resolves the signed-in editor from the session, re-checking authorization when
 * the cached decision has expired.
 *
 * Authentication happened once, at sign-in. Authorization is *not* permanent: the
 * person may have been removed from the group since. Re-checking on a timer is the
 * compromise between asking the Directory API on every request and letting a
 * removed member keep working until their cookie expires.
 */
export function loadAuth(isAuthorized: AuthorizationCheck = createAuthorization()) {
  return auth({
    schemes: [
      createSessionAuthScheme<Editor, StoredEditor>({
        invalidate(session) {
          session.unset(EDITOR_SESSION_KEY)
        },
        message: 'K této aplikaci nemáte přístup.',
        name: 'session',
        // `Session.get` is untyped by design, so the shape is asserted once here
        // rather than at every place the stored editor is read.
        read: (session) => (session.get(EDITOR_SESSION_KEY) as StoredEditor | undefined) ?? null,
        async verify(stored, context) {
          if (stored.authorizedUntil > Date.now()) {
            return { displayName: stored.displayName, email: stored.email, id: stored.id }
          }

          let decision = await isAuthorized({
            email: stored.email,
            // Already verified at sign-in; this is a re-check of the *group*, and
            // the domain was settled when the account was first let in.
            emailVerified: true,
            hostedDomain: stored.email.split('@')[1] ?? null,
            name: stored.displayName,
            subject: stored.email,
          })

          if (!decision.allowed) {
            // A "don't know" (service unreachable) is also a refusal here, and
            // deliberately not written back — the next request tries again.
            return null
          }

          // The id the session already carried, not one looked up again: the group service
          // was asked about an address and has nothing to say about which row it belongs to.
          let editor = { ...decision.editor, id: stored.id }

          context.get(Session)?.set(EDITOR_SESSION_KEY, {
            authorizedUntil: Date.now() + AUTHORIZATION_TTL_MS,
            ...editor,
          } satisfies StoredEditor)

          return editor
        },
      }),
    ],
  })
}

/**
 * Protects a controller.
 *
 * `requireAuth()` answers an anonymous request with a bodiless 401 by default,
 * which in a browser looks like the app is broken. This sends people to the
 * sign-in page instead, remembering where they were headed.
 */
export function requireEditor() {
  return requireAuth<Editor>({
    onFailure(context) {
      let returnTo = context.url.pathname + context.url.search
      let target = `${routes.auth.signIn.href()}?returnTo=${encodeURIComponent(returnTo)}`
      return redirect(target, 303)
    },
  })
}
