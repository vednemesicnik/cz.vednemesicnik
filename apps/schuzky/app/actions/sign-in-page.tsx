import type { Handle } from 'remix/component'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { SignInCard } from '@vednemesicnik/ui/public/sign-in-card/component.tsx'
import { SignedOutCard } from '@vednemesicnik/ui/public/signed-out-card/component.tsx'
import { SoloCardColumn } from '@vednemesicnik/ui/public/solo-card-column/component.tsx'
import { SoloCardNote } from '@vednemesicnik/ui/public/solo-card-note/component.tsx'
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
 * or the expiry of a sign-in, and the signed-out card after _Odhlásit se_. A guest has no account
 * to sign in with, so the sentence for them stands under the card, not in it.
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
          <SoloCardColumn>
            <SignInCard
              isExpired={error === 'expired'}
              message={error === undefined ? undefined : domainSignInMessage(error, domain)}
              note={tied`S účtem @${domain}.`}
              signInHref={start}
              title="Přihlášení do Schůzek"
            />
            <SoloCardNote>
              {tied`Nemáte účet na doméně spolku? Hlasujte přes osobní odkaz z e-mailové pozvánky.`}
            </SoloCardNote>
          </SoloCardColumn>
        </CardPage>
      </Document>
    )
  }
}
