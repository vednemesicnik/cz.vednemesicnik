import type { Handle } from 'remix/component'

import { ButtonLink } from '../public/button-link/component.tsx'
import { tied } from '../public/typography.ts'
import { SignInCard } from '../sign-in-card/component.tsx'
import { SignInText } from '../sign-in-text/component.tsx'

/* Google's own sign-out, the only way to end the Google session an app never held. */
const GOOGLE_SIGN_OUT_URL = 'https://accounts.google.com/Logout'

export type SignedOutCardProps = {
  /** Where _Přihlásit se znovu_ goes: the app's way to Google. */
  signInHref: string
  /** `ve 14:38`, from a message read once, so a reload keeps the state and loses the time. */
  signedOutAt?: string
}

/**
 * The sign-in page after _Odhlásit se_ (Publikace `10b`): the time, a word about the Google
 * account still signed in on a shared computer, the way back in and Google's own sign-out. The
 * way to Google is a whole-page navigation (`data-rmx-document`), as on the sign-in itself.
 */
export function SignedOutCard(handle: Handle<SignedOutCardProps>) {
  return () => {
    let { signInHref, signedOutAt } = handle.props
    let note = tied`Na sdíleném počítači se ještě odhlaste z účtu Google.`

    return (
      <SignInCard title="Jste odhlášeni">
        <SignInText>
          {signedOutAt === undefined ? note : `Odhlášeno ${signedOutAt}. ${note}`}
        </SignInText>
        <ButtonLink data-rmx-document href={signInHref}>
          Přihlásit se znovu
        </ButtonLink>
        <ButtonLink href={GOOGLE_SIGN_OUT_URL} variant="ghost">
          {tied`Odhlásit i účet Google`}
        </ButtonLink>
      </SignInCard>
    )
  }
}
