import type { Handle } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { SignInCard } from '@vednemesicnik/ui/sign-in-card/component.tsx'

import type { SignInRefusal } from '../../auth/sign-in.ts'
import { routes } from '../../routes.ts'
import { CardPage } from '../../ui/card-page/component.tsx'
import { Document } from '../document.tsx'

export type SignInPageProps = {
  /** Without the `@`. */
  domain: string
  error?: SignInRefusal
  redirectTo?: string
  /** The address `not-admin` names: the account the person just tried. */
  refusedEmail?: string
}

function refusalMessage(error: SignInRefusal, domain: string, refusedEmail: string | undefined) {
  switch (error) {
    case 'domain':
      return tied`Přihlaste se účtem @${domain}. Jiným účtem se do správy přihlásit nelze.`
    case 'not-admin':
      return refusedEmail === undefined
        ? tied`Účet mezi správci účtů není.`
        : tied`Účet ${refusedEmail} mezi správci účtů není.`
    case 'oauth':
      return tied`Zkuste přihlášení přes Google znovu.`
  }
}

/**
 * `20a`: the way in for the administrators, and the same page with a refusal after the return
 * from Google. The way to Google is a whole-page navigation (`data-rmx-document`): the client
 * runtime would otherwise fetch it within the page, and the browser refuses to follow that fetch
 * to accounts.google.com.
 */
export function SignInPage(handle: Handle<SignInPageProps>) {
  return () => {
    let { domain, error, redirectTo, refusedEmail } = handle.props
    let start =
      redirectTo === undefined
        ? routes.admin.google.start.href()
        : `${routes.admin.google.start.href()}?${new URLSearchParams({ redirectTo })}`

    return (
      <Document title="Přihlášení">
        <CardPage>
          <SignInCard hasWordmark title="Přihlášení do Účtů">
            {error === undefined ? null : (
              <Callout tone="error">{refusalMessage(error, domain, refusedEmail)}</Callout>
            )}
            <a class="vdm-btn vdm-btn--primary" data-rmx-document href={start}>
              Přihlásit se přes Google
            </a>
            <p class="vdm-signin__note vdm-signin__note--quiet">
              {tied`Jen pro správce účtů spolku.`}
            </p>
          </SignInCard>
        </CardPage>
      </Document>
    )
  }
}
