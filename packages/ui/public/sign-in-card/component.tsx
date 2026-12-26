import type { Handle } from 'remix/component'

import { ButtonLink } from '../button-link/component.tsx'
import { Callout } from '../callout/component.tsx'
import { SoloCard } from '../solo-card/component.tsx'
import { SoloCardNote } from '../solo-card-note/component.tsx'

export type SignInCardProps = {
  /** The message is an expired sign-in: news, not a refusal. */
  isExpired?: boolean
  /** Why the person is back here: a refusal after Google's answer, or a sign-in that ran out. */
  message?: string
  /** Which account signs in: _S účtem @vednemesicnik.cz._ */
  note: string
  /** The app's way to Google. */
  signInHref: string
  /** _Přihlášení do Portálu_. */
  title: string
}

/**
 * The way into an app through Google (Publikace `10a`), with `SignedOutCard` after _Odhlásit se_.
 * The way to Google is a whole-page navigation (`data-rmx-document`): the client runtime would
 * otherwise fetch it within the page, and the browser refuses to follow that fetch to
 * accounts.google.com.
 */
export function SignInCard(handle: Handle<SignInCardProps>) {
  return () => {
    let { isExpired = false, message, note, signInHref, title } = handle.props
    return (
      <SoloCard hasWordmark title={title}>
        {message === undefined ? null : (
          <Callout tone={isExpired ? 'info' : 'error'}>{message}</Callout>
        )}
        <ButtonLink data-rmx-document href={signInHref}>
          Přihlásit se přes Google
        </ButtonLink>
        <SoloCardNote isQuiet>{note}</SoloCardNote>
      </SoloCard>
    )
  }
}
