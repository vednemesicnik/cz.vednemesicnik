import type { Handle } from 'remix/component'
import { css } from 'remix/component'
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

/* The card and the guests' sentence under it, one column the card's width (`10a`). */
const columnStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexDirection: 'column',
  gap: '16px',
  maxWidth: '400px',
  width: '100%',
})

/** `10a`'s sentence for an account off the domain, which the open link's form shows too (`17g`). */
export function domainRefusal(domain: string): string {
  return tied`Vyberte účet Google, který spolek založil na doméně @${domain}.`
}

function errorMessage(error: DomainSignInError, domain: string): string {
  switch (error) {
    case 'domain':
      return domainRefusal(domain)
    case 'expired':
      return tied`Přihlášení vypršelo. Přihlaste se znovu a pokračujte tam, kde jste skončili.`
    case 'oauth':
      return tied`Zkuste přihlášení přes Google znovu.`
  }
}

/**
 * `10a`: the way in for every account on the domain, with a refusal after the return from Google
 * or the expiry of a sign-in, and the signed-out card after _Odhlásit se_. A guest has no account
 * to sign in with, so the sentence for them stands under the card, not in it. The way to Google is
 * a whole-page navigation (`data-rmx-document`): the client runtime would otherwise fetch it
 * within the page, and the browser refuses to follow that fetch to accounts.google.com.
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
          <div mix={columnStyle}>
            <SoloCard hasWordmark title="Přihlášení do Schůzek">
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
            <SoloCardNote>
              {tied`Nemáte účet na doméně spolku? Hlasujte přes osobní odkaz z e-mailové pozvánky.`}
            </SoloCardNote>
          </div>
        </CardPage>
      </Document>
    )
  }
}
