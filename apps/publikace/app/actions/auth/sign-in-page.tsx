import type { Handle } from 'remix/component'

import { routes } from '../../routes.ts'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardNote } from '@vednemesicnik/ui/public/solo-card-note/component.tsx'
import { SignedOutCard } from '@vednemesicnik/ui/public/signed-out-card/component.tsx'
import { Document } from '../document.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/** The refusals `10a` has a sentence for, as they come in `?error=`. */
export type SignInError = 'domain' | 'expired' | 'notlisted' | 'oauth' | 'unavailable'

export const SIGN_IN_ERRORS: readonly SignInError[] = [
  'domain',
  'expired',
  'notlisted',
  'oauth',
  'unavailable',
]

export type SignInPageProps = {
  /** Without the `@`. */
  domain: string
  error?: SignInError
  redirectTo?: string
  /** The address `notlisted` names: the account the person just tried. */
  refusedEmail?: string
  /** `10b`: the same page after _Odhlásit se_. */
  isSignedOut: boolean
  /** `ve 14:38`, from a message read once, so a reload keeps the state and loses the time. */
  signedOutAt?: string
}

function errorMessage(error: SignInError, domain: string, refusedEmail: string | undefined) {
  switch (error) {
    case 'domain':
      return tied`Vyberte účet Google, který spolek založil na doméně @${domain}.`
    case 'expired':
      return tied`Přihlášení vypršelo. Přihlaste se znovu a pokračujte tam, kde jste skončili.`
    case 'notlisted':
      return refusedEmail === undefined
        ? tied`Požádejte šéfredakci o kontakt na správce Publikace. Účet nemá přístup.`
        : tied`Požádejte šéfredakci o kontakt na správce Publikace. Účet ${refusedEmail} nemá přístup.`
    case 'oauth':
      return 'Zkuste přihlášení přes Google znovu.'
    case 'unavailable':
      return 'Zkuste se přihlásit za chvíli znovu. Přístup se teď nepodařilo ověřit.'
  }
}

/**
 * `10a`, `10b` and `10c`: one page, the way in and the state after leaving. The way to Google is
 * a whole-page navigation (`data-rmx-document`): the client runtime would otherwise fetch it
 * within the page, and the browser refuses to follow that fetch to accounts.google.com.
 */
export function SignInPage(handle: Handle<SignInPageProps>) {
  return () => {
    let { domain, error, redirectTo, refusedEmail, isSignedOut, signedOutAt } = handle.props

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
          <SoloCard hasWordmark title="Přihlášení do Publikace">
            {error === undefined ? null : (
              <Callout tone={error === 'expired' ? 'info' : 'error'}>
                {errorMessage(error, domain, refusedEmail)}
              </Callout>
            )}
            <ButtonLink data-rmx-document href={start}>
              Přihlásit se přes Google
            </ButtonLink>
            <SoloCardNote isQuiet>
              {tied`S účtem @${domain}, který má přístup do Publikace.`}
            </SoloCardNote>
          </SoloCard>
        </CardPage>
      </Document>
    )
  }
}
