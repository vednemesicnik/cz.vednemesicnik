import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { routes } from '../../routes.ts'
import { Document } from '../../ui/document.tsx'
import { ghostButton, primaryButton, secondaryButton } from '../../ui/public/button.ts'

/**
 * The way in — and, in one variant, the page that says you are out.
 *
 * The design gives this page the whole window rather than a card in the middle of
 * one: the wordmark top left, the invitation set large against open space, and the
 * one button that does anything. There is no primary button here — the Google
 * button is the design's secondary tone with the Google mark in it, because
 * repainting a third-party sign-in control in our own accent is how it stops being
 * recognisable as Google's.
 *
 * ## The signed-out state
 *
 * `/sign-in?signed-out=1` is this same page with four strings changed — eyebrow, title,
 * lead and the button's words. Not a second page, because it is not a second place: you
 * are at the door either way, and the only difference is which side you just came from.
 *
 * There the button **is** primary and drops the Google mark, which the paragraph above
 * survives rather than contradicts. That argument is about first arrival, where the mark
 * tells a stranger what kind of sign-in this is. Somebody who has just signed out knows
 * exactly what they signed in with; what they need is which of the two things on screen
 * is the ordinary one.
 */

const pageStyle = css({
  display: 'flex',
  flexDirection: 'column',
  minHeight: '100vh',
  padding: '52px 64px',

  '@media (max-width: 640px)': {
    padding: '32px 24px',
  },
})

const brandStyle = css({
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-md)',
})

const brandDotStyle = css({ color: 'var(--color-accent)' })

const brandOrgStyle = css({
  color: 'var(--color-ink-soft)',
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 400,
  lineHeight: 'var(--line-height-2xs)',
  marginTop: '2px',
})

const bodyStyle = css({
  margin: 'auto 0',
  maxWidth: '520px',
  padding: '40px 0',
})

const kickerStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-3xs)',
  lineHeight: 'var(--line-height-3xs)',
  marginBottom: '12px',
})

/* No breakpoint of its own, deliberately: `display-lg` is built on
   `--type-scale-ratio-lg`, which the token sheet retunes at 1000px and 640px, so the step
   shrinks itself. A rule here would be the same decision written in a second file, free
   to disagree with the first. */
const titleStyle = css({
  fontSize: 'var(--font-size-display-lg)',
  lineHeight: 'var(--line-height-display-lg)',
  margin: '0 0 16px',
  textWrap: 'pretty',
})

const leadStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-md)',
  lineHeight: 'var(--line-height-md)',
  margin: '0 0 28px',
  maxWidth: '440px',
})

const googleButtonStyle = css({ gap: '11px', padding: '11px 18px' })

const fineStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  margin: '18px 0 0',
  maxWidth: '440px',
})

const errorStyle = css({
  background: 'var(--color-danger-fill)',
  border: '1px solid var(--color-danger-line)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  margin: '0 0 18px',
  maxWidth: '440px',
  padding: '12px 15px',
})

const noticeStyle = css({
  background: 'var(--color-warn-fill)',
  border: '1px solid var(--color-warn-line)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-warn-ink)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  margin: 0,
  maxWidth: '440px',
  padding: '12px 15px',
})

const footStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
})

/*
 * Google's own sign-out, and the only thing that can end a Google session this app never
 * had a handle on — it holds a session of its own, nothing more.
 *
 * No `data-rmx-document` beside it, unlike the sign-in link: the client runtime leaves
 * cross-origin destinations alone, and this one is cross-origin from the first character.
 */
const GOOGLE_SIGN_OUT_URL = 'https://accounts.google.com/Logout'

export type SignInPageProps = {
  /** Why the previous attempt let nobody in, or that the sign-in ran out. */
  error?: string
  /** False when no Google OAuth client is configured — development only. */
  isGoogleConfigured: boolean
  /** True on `/sign-in?signed-out=1` — the same page in the state after leaving. */
  isSignedOut?: boolean
  /** Where the sign-in comes back to. */
  redirectTo?: string
  /**
   * "ve 14:38", the moment of the sign-out. Absent once the flash behind it has been read, so
   * a refresh keeps the state and loses the clock.
   */
  signedOutAt?: string
}

export function SignInPage(handle: Handle<SignInPageProps>) {
  return () => {
    let { error, isGoogleConfigured, isSignedOut = false, redirectTo, signedOutAt } = handle.props

    let target =
      redirectTo === undefined
        ? routes.auth.google.start.href()
        : `${routes.auth.google.start.href()}?${new URLSearchParams({ redirectTo })}`

    let kicker = isSignedOut
      ? signedOutAt === undefined
        ? 'Odhlášeno'
        : `Odhlášeno ${signedOutAt}`
      : 'Interní fakturace spolku'

    return (
      <Document title={isSignedOut ? 'Odhlášeno' : 'Přihlášení'}>
        <div mix={pageStyle}>
          <div mix={brandStyle}>
            Fakturace<span mix={brandDotStyle}>.</span>
            <div mix={brandOrgStyle}>Vedneměsíčník, z. s.</div>
          </div>

          <div mix={bodyStyle}>
            <div mix={kickerStyle}>{kicker}</div>
            <h1 mix={titleStyle}>
              {isSignedOut ? 'Jste odhlášeni' : 'Přihlaste se svým spolkovým účtem'}
            </h1>
            <p mix={leadStyle}>
              {isSignedOut
                ? 'Data spolku nejsou na tomto počítači nikde uložená. Na sdíleném počítači se ještě odhlaste z účtu Google.'
                : 'Aplikace je jen pro členy výboru. Přihlášení běží přes Google, žádné další heslo se neukládá.'}
            </p>

            {error === undefined ? null : (
              <p mix={errorStyle} role="alert">
                {error}
              </p>
            )}

            {/*
              `data-rmx-document` opts the sign-in link out of client-side navigation, and
              it is required rather than cosmetic. /sign-in/google is same-origin, so
              the runtime intercepts the click and fetches it — but the route answers
              302 to accounts.google.com, and the runtime has nothing it can render
              from a cross-origin redirect. The result is a silently dead button: the
              URL changes, the page does not. A document navigation lets the browser
              follow the redirect itself.
            */}
            {isGoogleConfigured ? (
              <>
                <div mix={actionsStyle}>
                  {isSignedOut ? (
                    <a href={target} mix={primaryButton} data-rmx-document="">
                      Přihlásit se znovu
                    </a>
                  ) : (
                    <a
                      href={target}
                      mix={[secondaryButton, googleButtonStyle]}
                      data-rmx-document=""
                    >
                      <GoogleMark />
                      Přihlásit se přes Google
                    </a>
                  )}
                  {isSignedOut ? (
                    <a href={GOOGLE_SIGN_OUT_URL} mix={ghostButton}>
                      Odhlásit i účet Google
                    </a>
                  ) : null}
                </div>
                {/*
                  Who may sign in is the first visit's question. After signing out the lead
                  above already carries the one thing worth saying, and a second block of
                  grey under it would be noise on a screen whose whole job is "you are out".
                */}
                {isSignedOut ? null : (
                  <p mix={fineStyle}>
                    Povolené jsou jen účty spolku. Jiný účet aplikace odmítne — účty spravuje
                    správce Google Workspace.
                  </p>
                )}
              </>
            ) : (
              <p mix={noticeStyle}>
                Přihlášení přes Google není nastavené. Doplňte <code>GOOGLE_CLIENT_ID</code> a{' '}
                <code>GOOGLE_CLIENT_SECRET</code> do <code>.env</code>.
              </p>
            )}
          </div>

          <div mix={footStyle}>Interní aplikace spolku Vedneměsíčník</div>
        </div>
      </Document>
    )
  }
}

/** Google's own four-colour mark, at the size the design sets it. */
function GoogleMark() {
  return () => (
    <svg aria-hidden="true" height="17" viewBox="0 0 18 18" width="17">
      <path
        d="M17.6 9.2c0-.6-.1-1.2-.2-1.7H9v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z"
        fill="#4285F4"
      />
      <path
        d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3A9 9 0 0 0 9 18z"
        fill="#34A853"
      />
      <path d="M3.9 10.7a5.4 5.4 0 0 1 0-3.4V5H.9a9 9 0 0 0 0 8l3-2.3z" fill="#FBBC05" />
      <path
        d="M9 3.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6A9 9 0 0 0 .9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6z"
        fill="#EA4335"
      />
    </svg>
  )
}
