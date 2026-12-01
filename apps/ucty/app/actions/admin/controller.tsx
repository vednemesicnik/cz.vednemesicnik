import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { localPath } from '@vednemesicnik/server-kit/sign-in/local-path.ts'

import { ADMINISTRATOR_SESSION_KEY, REFUSED_EMAIL_SESSION_KEY } from '../../auth/session.server.ts'
import { SIGN_IN_REFUSALS } from '../../auth/sign-in.ts'
import type { AdministratorStore } from '../../data/administrators.server.ts'
import type { Settings } from '../../data/settings.server.ts'
import { requireAdministrator } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { SettingsPage } from './settings-page.tsx'
import { SignInPage } from './sign-in-page.tsx'

export type AdminControllerDependencies = {
  administrators: AdministratorStore
  /** Without the `@`. */
  domain: string
  settings: () => Promise<Settings>
}

/** `/admin/**` but the return from Google: the sign-in (`20a`), the sign-out and Settings (`20f`). */
export default function createAdminController({
  administrators,
  domain,
  settings,
}: AdminControllerDependencies) {
  return createController(routes.admin, {
    actions: {
      /* Until the requests' list (`20b`) exists, the administrators' first page is Settings. */
      index: {
        middleware: [requireAdministrator()],
        handler: () => redirect(routes.admin.settings.href(), 303),
      },

      signIn(context) {
        let params = context.url.searchParams
        let redirectTo = localPath(params.get('redirectTo'))
        let errorParam = params.get('error')
        let error = SIGN_IN_REFUSALS.find((code) => code === errorParam)

        // Somebody already in has nothing to do here, unless there is a refusal to read.
        if (context.auth.ok && error === undefined) {
          return redirect(redirectTo ?? routes.admin.index.href(), 303)
        }

        let refusedEmail = context.get(Session).get(REFUSED_EMAIL_SESSION_KEY)
        return context.render(
          <SignInPage
            domain={domain}
            error={error}
            redirectTo={redirectTo}
            refusedEmail={typeof refusedEmail === 'string' ? refusedEmail : undefined}
          />,
        )
      },

      /** The id is rotated, so the old one cannot be replayed, and its row goes with it. */
      signOut(context) {
        let session = context.get(Session)
        session.unset(ADMINISTRATOR_SESSION_KEY)
        session.regenerateId(true)
        return redirect(routes.admin.signIn.href(), 303)
      },

      settings: {
        middleware: [requireAdministrator()],
        async handler(context) {
          return context.render(
            <SettingsPage
              administrator={context.auth.identity}
              administrators={await administrators.list()}
              noticeEmail={(await settings()).noticeEmail}
            />,
          )
        },
      },
    },
  })
}
