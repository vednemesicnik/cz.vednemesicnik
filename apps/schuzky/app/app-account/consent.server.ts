import {
  type ConnectionReturn,
  createAccountProvider,
} from '@vednemesicnik/server-kit/app-account/connect.server.ts'
import { finishExternalAuth, startExternalAuth } from 'remix/auth'
import type { RequestContext } from 'remix/router'

import { APP_ACCOUNT_SCOPES } from '../domain/app-account.ts'
import type { GoogleCredentials } from '../environment.server.ts'
import { routes } from '../routes.ts'

/** How Google's consent ended, before anybody looks at whose account came back. */
export type ConsentAnswer =
  | { error: unknown; isCancelled: boolean; ok: false }
  | { ok: true; returned: ConnectionReturn }

/* Any action's context: the consent reads only the session and the address, as Remix types it. */
type AnyContext = RequestContext<any, any>

/** Google's consent for the app's account: the way there, and what came back from it. */
export type AccountConsent = {
  finish(context: AnyContext): Promise<ConsentAnswer>
  /** Sends the browser to Google, or `null` where no OAuth client is configured. */
  start(context: AnyContext): Promise<Response> | null
}

export type ConsentClient = {
  /** The app's own OAuth client, or `null` outside production when none is configured. */
  credentials: GoogleCredentials | null
  /** Without the `@`. */
  domain: string
  /** The account Google offers first. */
  expectedEmail: string
  /** Where the app is reached. */
  origin: string
}

/** Google's consent on the app's own client, with `state` and PKCE as the sign-in has them. */
export function createGoogleConsent({
  credentials,
  domain,
  expectedEmail,
  origin,
}: ConsentClient): AccountConsent {
  let provider = createAccountProvider({
    callbackPath: routes.settings.account.callback.href(),
    credentials,
    origin,
    scopes: APP_ACCOUNT_SCOPES,
  })

  return {
    async finish(context) {
      let google = provider(domain, expectedEmail)
      if (google === null) {
        return { error: new Error('No OAuth client is configured'), isCancelled: false, ok: false }
      }
      try {
        let { result } = await finishExternalAuth(google, context)
        return {
          ok: true,
          returned: {
            claims: result.profile as unknown as Record<string, unknown>,
            refreshToken: result.tokens.refreshToken,
            scopes: result.tokens.scope ?? [],
          },
        }
      } catch (error) {
        /* A cancelled consent comes back as `error=access_denied`; an expired transaction or
           Google being down is any other error. */
        let isCancelled = context.url.searchParams.get('error') === 'access_denied'
        return { error, isCancelled, ok: false }
      }
    },

    start(context) {
      let google = provider(domain, expectedEmail)
      return google === null ? null : startExternalAuth(google, context, { returnTo: null })
    },
  }
}
