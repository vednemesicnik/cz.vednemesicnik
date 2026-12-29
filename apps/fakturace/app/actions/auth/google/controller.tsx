import {
  completeAuth,
  createGoogleAuthProvider,
  finishExternalAuth,
  startExternalAuth,
} from 'remix/auth'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'

import {
  appOrigin,
  authorizedDomain,
  createAuthorization,
  googleCredentials,
} from '../../../auth/environment.server.ts'
import type { VerifiedGoogleProfile } from '../../../auth/is-authorized.server.ts'
import {
  AUTHORIZATION_TTL_MS,
  DEVICE_SESSION_KEY,
  EDITOR_SESSION_KEY,
  SIGN_IN_ERROR_KEY,
  type StoredDevice,
  type StoredEditor,
} from '../../../auth/session.server.ts'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'

const isAuthorized = createAuthorization()

/**
 * The Google OAuth client, or null when it is not configured.
 *
 * Built lazily and cached: outside production the app must still start without
 * Google credentials, so the sign-in page can explain what is missing instead of
 * the process failing to boot.
 */
let cachedProvider: ReturnType<typeof createGoogleAuthProvider> | null | undefined

function provider() {
  if (cachedProvider === undefined) {
    let credentials = googleCredentials()

    cachedProvider =
      credentials === null
        ? null
        : createGoogleAuthProvider({
            authorizationParams: {
              // A hint to Google's account chooser, not a security control — a
              // personal account can still come back, which is why the server-side
              // check below is the real gate.
              hd: authorizedDomain(),
              prompt: 'select_account',
            },
            clientId: credentials.clientId,
            clientSecret: credentials.clientSecret,
            redirectUri: new URL(routes.auth.google.callback.href(), appOrigin()),
          })
  }

  return cachedProvider
}

function refuse(context: { get: (key: typeof Session) => unknown }, message: string): Response {
  let session = context.get(Session) as { flash?: (key: string, value: string) => void } | undefined
  session?.flash?.(SIGN_IN_ERROR_KEY, message)
  return redirect(routes.auth.signIn.href(), 303)
}

/**
 * What the browser said about itself, for the list of sign-ins.
 *
 * **The last hop of `X-Forwarded-For`, never the first.** The header is a chain each proxy
 * *appends* to, so the leftmost entry is whatever the client claimed — anybody signing in
 * could send `X-Forwarded-For: 8.8.8.8` and have that kept. The rightmost is
 * the one our own infrastructure wrote, and the address is kept to be traced afterwards
 * (`Nastavení 9a` keeps it off the screen), so a value somebody chose is worse than none.
 */
function describeDevice(request: Request): StoredDevice {
  let hops = request.headers.get('X-Forwarded-For')?.split(',') ?? []
  let nearest = hops.at(-1)?.trim()

  return {
    ip: nearest === undefined || nearest === '' ? null : nearest,
    userAgent: request.headers.get('User-Agent'),
  }
}

/** Reads the claims this app cares about off the verified ID token. */
function toProfile(profile: Record<string, unknown>): VerifiedGoogleProfile {
  return {
    email: typeof profile.email === 'string' ? profile.email : '',
    emailVerified: profile.email_verified === true,
    hostedDomain: typeof profile.hd === 'string' ? profile.hd : null,
    name: typeof profile.name === 'string' ? profile.name : null,
  }
}

export default createController(routes.auth.google, {
  actions: {
    async start(context) {
      let google = provider()
      if (google === null) {
        return refuse(context, 'Přihlášení přes Google zatím není nastavené.')
      }

      return await startExternalAuth(google, context, {
        returnTo: context.url.searchParams.get('returnTo'),
      })
    },

    async callback(context) {
      let google = provider()
      if (google === null) {
        return refuse(context, 'Přihlášení přes Google zatím není nastavené.')
      }

      let finished
      try {
        finished = await finishExternalAuth(google, context)
      } catch {
        // A tampered, replayed or expired transaction. Nothing useful to tell the
        // user beyond "try again".
        return refuse(context, 'Přihlášení se nepodařilo dokončit. Zkuste to prosím znovu.')
      }

      let profile = toProfile(finished.result.profile as Record<string, unknown>)

      let decision = await isAuthorized(profile)
      if (!decision.allowed) {
        return refuse(context, decision.reason)
      }

      /*
       * The person is written only once the group has said yes, and a failure to write them
       * refuses the sign-in rather than letting somebody in without a row, which everything
       * that belongs to a person hangs off.
       */
      let person
      try {
        person = await context
          .get(Repository)
          .recordSignIn(decision.editor.email, decision.editor.displayName, Temporal.Now.instant())
      } catch {
        return refuse(context, 'Přihlášení se nepodařilo dokončit. Zkuste to prosím znovu.')
      }

      // Rotates the session id, so a session fixed before sign-in is worthless.
      let session = completeAuth(context)
      session.set(EDITOR_SESSION_KEY, {
        authorizedUntil: Date.now() + AUTHORIZATION_TTL_MS,
        displayName: person.displayName,
        email: person.email,
        id: person.id,
      } satisfies StoredEditor)
      session.set(DEVICE_SESSION_KEY, describeDevice(context.request))

      return redirect(finished.returnTo ?? routes.invoices.index.href(), 303)
    },
  },
})
