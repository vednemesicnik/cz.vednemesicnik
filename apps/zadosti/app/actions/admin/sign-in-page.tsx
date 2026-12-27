import type { Handle } from 'remix/component'
import { domainSignInMessage } from '@vednemesicnik/server-kit/sign-in/domain-decision.ts'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { SignInCard } from '@vednemesicnik/ui/public/sign-in-card/component.tsx'
import { SignedOutCard } from '@vednemesicnik/ui/public/signed-out-card/component.tsx'

import type { SignInError } from '../../auth/sign-in.ts'
import { routes } from '../../routes.ts'
import { Document } from '../document.tsx'

export type SignInPageProps = {
  /** Without the `@`. */
  domain: string
  error?: SignInError
  redirectTo?: string
  /** The address `not-admin` names: the account the person just tried. */
  refusedEmail?: string
  /** `20u`: the same page after _Odhlásit se_. */
  isSignedOut: boolean
  /** `ve 14:38`, from a message read once, so a reload keeps the state and loses the time. */
  signedOutAt?: string
}

function errorMessage(error: SignInError, domain: string, refusedEmail: string | undefined) {
  switch (error) {
    case 'not-admin':
      return refusedEmail === undefined
        ? tied`Tento účet nemá přístup do správy.`
        : tied`Účet ${refusedEmail} nemá přístup do správy.`
    case 'unavailable':
      return tied`Zkuste se přihlásit za chvíli znovu. Přístup se teď nepodařilo ověřit.`
    default:
      return domainSignInMessage(error, domain)
  }
}

/**
 * `20a`: the way in for the administrator and the members of the kinds' groups, with a refusal
 * after the return from Google; `20t` after the sign-in ran out; `20u` after leaving.
 */
export function SignInPage(handle: Handle<SignInPageProps>) {
  return () => {
    let { domain, error, redirectTo, refusedEmail, isSignedOut, signedOutAt } = handle.props
    let start =
      redirectTo === undefined
        ? routes.admin.google.start.href()
        : `${routes.admin.google.start.href()}?${new URLSearchParams({ redirectTo })}`

    if (isSignedOut) {
      return (
        <Document title="Odhlášeno">
          <CardPage>
            <SignedOutCard signInHref={start} signedOutAt={signedOutAt} />
          </CardPage>
        </Document>
      )
    }

    return (
      <Document title="Přihlášení">
        <CardPage>
          <SignInCard
            isExpired={error === 'expired'}
            message={error === undefined ? undefined : errorMessage(error, domain, refusedEmail)}
            note={tied`S účtem @${domain}, který má přístup do správy.`}
            signInHref={start}
            title="Přihlášení do Žádostí"
          />
        </CardPage>
      </Document>
    )
  }
}
