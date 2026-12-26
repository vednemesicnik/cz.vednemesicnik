import type { Handle } from 'remix/component'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { SignInCard } from '@vednemesicnik/ui/public/sign-in-card/component.tsx'
import { SignedOutCard } from '@vednemesicnik/ui/public/signed-out-card/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  domainSignInMessage,
  type DomainSignInError,
} from '@vednemesicnik/server-kit/sign-in/domain-decision.ts'
import { routes } from '../routes.ts'
import { Document } from './document.tsx'

export type SignInPageProps = {
  /** Without the `@`. */
  domain: string
  error?: DomainSignInError
  /** The same page after _Odhlásit se_. */
  isSignedOut: boolean
  redirectTo?: string
  /** `ve 14:38`, from a message read once, so a reload keeps the state and loses the time. */
  signedOutAt?: string
}

/**
 * `10a`: the way in for every account on the domain, with a refusal after the return from Google
 * or the expiry of a sign-in, and the signed-out card after _Odhlásit se_.
 */
export function SignInPage(handle: Handle<SignInPageProps>) {
  return () => {
    let { domain, error, isSignedOut, redirectTo, signedOutAt } = handle.props
    let start =
      redirectTo === undefined
        ? routes.google.start.href()
        : `${routes.google.start.href()}?${new URLSearchParams({ redirectTo })}`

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
            message={error === undefined ? undefined : domainSignInMessage(error, domain)}
            note={tied`S účtem @${domain}.`}
            signInHref={start}
            title="Přihlášení do Portálu"
          />
        </CardPage>
      </Document>
    )
  }
}
