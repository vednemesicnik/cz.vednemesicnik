import type { Handle } from 'remix/component'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { SignInCard } from '@vednemesicnik/ui/public/sign-in-card/component.tsx'
import { SignedOutCard } from '@vednemesicnik/ui/public/signed-out-card/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { type SignInError, signInMessage } from '../../auth/sign-in.ts'
import { routes } from '../../routes.ts'
import { Document } from '../../ui/document.tsx'

export type SignInPageProps = {
  /** Without the `@`. */
  domain: string
  error?: SignInError
  /** The same page after _Odhlásit se_. */
  isSignedOut: boolean
  /** Where the sign-in comes back to. */
  redirectTo?: string
  /** The address `notlisted` names: the account the person just tried. */
  refusedEmail?: string
  /** `ve 14:38`, from a message read once, so a reload keeps the state and loses the time. */
  signedOutAt?: string
}

/**
 * The way in (`Přístup 1a`), with a refusal after the return from Google (`9b`), and the page after
 * leaving (`Přístup 1b`).
 */
export function SignInPage(handle: Handle<SignInPageProps>) {
  return () => {
    let { domain, error, isSignedOut, redirectTo, refusedEmail, signedOutAt } = handle.props
    let start =
      redirectTo === undefined
        ? routes.auth.google.start.href()
        : `${routes.auth.google.start.href()}?${new URLSearchParams({ redirectTo })}`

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
            message={
              error === undefined ? undefined : signInMessage(error, { domain, refusedEmail })
            }
            note={tied`S účtem @${domain}.`}
            signInHref={start}
            title={tied`Přihlášení do Fakturace`}
          />
        </CardPage>
      </Document>
    )
  }
}
