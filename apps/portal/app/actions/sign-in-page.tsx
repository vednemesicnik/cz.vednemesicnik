import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { SignedOutCard } from '@vednemesicnik/ui/public/signed-out-card/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardNote } from '@vednemesicnik/ui/public/solo-card-note/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { DomainSignInError } from '@vednemesicnik/server-kit/sign-in/domain-decision.ts'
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

/* The sentences every app's sign-in card gives (Schůzky's `10a`, worded by the copywriter). */
function errorMessage(error: DomainSignInError, domain: string): string {
  switch (error) {
    case 'domain':
      return tied`Vyberte účet Google, který spolek založil na doméně @${domain}.`
    case 'expired':
      return tied`Přihlášení vypršelo. Přihlaste se znovu a pokračujte tam, kde jste skončili.`
    case 'oauth':
      return tied`Zkuste přihlášení přes Google znovu.`
  }
}

/**
 * `10a`: the way in for every account on the domain, with a refusal after the return from Google
 * or the expiry of a sign-in, and the signed-out card after _Odhlásit se_. The way to Google is a
 * whole-page navigation (`data-rmx-document`): the client runtime would otherwise fetch it within
 * the page, and the browser refuses to follow that fetch to accounts.google.com.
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
          <SoloCard hasWordmark title="Přihlášení do Portálu">
            {error === undefined ? null : (
              <Callout tone={error === 'expired' ? 'info' : 'error'}>
                {errorMessage(error, domain)}
              </Callout>
            )}
            <ButtonLink data-rmx-document href={start}>
              Přihlásit se přes Google
            </ButtonLink>
            <SoloCardNote isQuiet>{tied`S účtem @${domain}.`}</SoloCardNote>
          </SoloCard>
        </CardPage>
      </Document>
    )
  }
}
