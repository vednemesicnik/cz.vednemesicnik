import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { IssuerLabel, SignatureImage } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import type { Question } from '../../ui/public/question.ts'
import { Fieldset } from '../../ui/field.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { PreferenceSwitch } from '../../ui/preference-switch/component.tsx'
import { ghostButton, secondaryButton } from '../../ui/public/button.ts'
import { focusRing } from '../../ui/public/focus.ts'
import { otherSignIns } from '../../ui/public/plurals.ts'
import { ThemeSwitch } from '../../ui/theme-switch/component.tsx'
import { SignatureUploadIsland } from './public/signature-upload-island.tsx'

/**
 * The editor's own preferences, on the one settings screen with no `Uložit`.
 *
 * `9i` gives this section nothing that is typed into a field and left waiting — an identity,
 * a way out, a preference that applies on the click, and a signature that carries its own
 * two buttons. That absence is what the screen is for: on a page holding both kinds of
 * control, the design had to write a sentence beside the button explaining which half it
 * saved. Here the question cannot be asked, so nothing has to answer it.
 *
 * The signature is here because it is this person's: it prints above their name, and nobody
 * else's document may carry it. `9a` still draws it in Údaje spolku, which is the drawing
 * lagging the decision rather than a second answer — and why the blocks the drawing does put
 * here stand above it.
 */

/* Capped like the preferences below it, so `Odhlásit` sits at the same right edge as the
   segments instead of being flung to the far side of a pane twice the drawn width. */
const rowStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '12px',
  marginBottom: '24px',
  maxWidth: '440px',
})

const avatarStyle = css({
  background: 'var(--color-accent-200)',
  borderRadius: '50%',
  color: 'var(--color-accent-800)',
  display: 'grid',
  flex: 'none',
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 600,
  height: '30px',
  lineHeight: 'var(--line-height-xs)',
  placeItems: 'center',
  width: '30px',
})

const textStyle = css({
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  minWidth: 0,
})

const emailStyle = css({
  color: 'var(--color-ink-soft)',
  display: 'block',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  /* `text-overflow` only has something to trim once the text is refused a line break —
     without this the address wraps instead of ending in an ellipsis. Same pair as the
     panel's copy in `app/ui/panel/component.tsx`. */
  whiteSpace: 'nowrap',
})

const signOutStyle = css({ marginLeft: 'auto' })

const preferencesStyle = css({ maxWidth: '440px' })

/*
 * The two forms of the word, and the segment shows the word itself: there is nothing to
 * name the choice with that is shorter or clearer than what it puts on the paper.
 *
 * No third option for "nechal jsem to být" — the absence of a choice is `Vystavil`, which
 * is what the first option already says.
 */
const ISSUER_LABEL_OPTIONS = [
  { label: 'Vystavil', value: 'Vystavil' },
  { label: 'Vystavila', value: 'Vystavila' },
]

/* Away from the sentence about the file, which belongs to the area above it: 16 pt of air
   says the choice stands beside the picture rather than under its caption. */
const issuerLabelStyle = css({ marginTop: '16px', maxWidth: '440px' })

const signInsBlockStyle = css({ marginTop: '46px' })

const signInListStyle = css({
  display: 'flex',
  flexDirection: 'column',
  maxWidth: '440px',
})

/* The rozcestník's row, at this block's width: name and a quieter second line on the left,
   whatever the row offers on the right. The rule below every row rather than between them,
   so the list has an edge to end on and the button under it is plainly not one of them. */
const signInRowStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--color-divider)',
  display: 'flex',
  gap: '12px',
  padding: '11px 0',
})

const lastSeenStyle = css({
  color: 'var(--color-ink-soft)',
  display: 'block',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

/* Neutral, and the only tag on this screen: it marks the row you are reading from, which is
   a fact about the list rather than a state anybody has to do something about. */
const currentTagStyle = css({
  background: 'var(--color-surface)',
  border: '1px solid var(--color-line-control)',
  borderRadius: 'var(--radius-pill)',
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-2xs)',
  marginLeft: 'auto',
  padding: '3px 9px',
  whiteSpace: 'nowrap',
})

/* `Základ a vstupy → 01 · Odkaz a akční slovo` on a `<button>`, which arrives with a border, a
   background and a font of its own that no link has to undo. Its own block rather than
   `actionWord` plus a reset, because each `css()` is a cascade layer and a later one wins
   whatever the specificity says — a reset written after it would take the hover with it. */
const endSignInStyle = css({
  background: 'none',
  border: 'none',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--color-accent-700)',
  cursor: 'pointer',
  font: 'inherit',
  margin: '-4px -8px',
  marginLeft: 'auto',
  padding: '4px 8px',
  whiteSpace: 'nowrap',

  '&:hover': { background: 'var(--color-accent-100)' },

  ...focusRing,
})

const endOthersStyle = css({ marginTop: '16px' })

const signatureBlockStyle = css({ marginTop: '46px' })

const noScriptStyle = css({ marginTop: '9px' })

const noteStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: '0 0 12px',
  maxWidth: '52ch',
})

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part !== '')
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('')
}

/**
 * The question *Ukončit ostatní přihlášení* asks, on either surface.
 *
 * Asked, and not red. `Navigace a hlášky → Dialog` reserves the red confirm for what changes a doklad;
 * ending a sign-in loses nothing that can be lost, since whoever knows the account signs in
 * again. What earns the question is the count — an unknown number of other people's browsers,
 * which the person has to read before they click.
 *
 * `others` is how many sign-ins are not this one, and it is in the title because that number is
 * the whole reason to ask.
 */
export function revokeOthersQuestion(others: number): Question {
  return {
    children: (
      <>
        Na těch zařízeních se aplikace odhlásí. Toto zařízení zůstane přihlášené — a kdo zná účet
        spolku, přihlásí se znovu.
      </>
    ),
    confirmLabel: 'Ukončit',
    post: routes.settings.revokeOtherSessions.href(),
    title: `Ukončit ${otherSignIns(others)}?`,
  }
}

/** One live sign-in, already put into the words the row prints. */
export type SignInRow = {
  /** The row being read from. It has no way to end itself — that is `Odhlásit`, above. */
  current: boolean
  device: string
  id: string
  lastSeen: string
}

export type AccountPageProps = {
  /** Never optional here: `requireEditor()` guarantees one, and this screen is about them. */
  editor: LayoutEditor
  /** The account's own choice, read from its row — unlike the theme, which is a cookie. */
  issuerLabel: IssuerLabel
  orgName: string
  signature: SignatureImage | null
  signatureError?: string
  signIns: readonly SignInRow[]
}

export function AccountPage(handle: Handle<AccountPageProps>) {
  return () => {
    let { editor, issuerLabel, orgName, signature, signatureError, signIns } = handle.props

    let others = signIns.filter((signIn) => !signIn.current).length

    return (
      <Layout
        breadcrumbs={[
          { href: routes.settings.index.href(), label: 'Nastavení' },
          { label: 'Váš účet' },
        ]}
        editor={editor}
        heading="Váš účet"
        orgName={orgName}
        section="settings"
        subtitle="Co patří vám, ne spolku."
        title="Váš účet"
      >
        <div mix={rowStyle}>
          <span aria-hidden="true" mix={avatarStyle}>
            {initials(editor.displayName)}
          </span>
          <span mix={textStyle}>
            {editor.displayName}
            <span mix={emailStyle}>{editor.email} · přihlášeno přes Google</span>
          </span>
          {/*
            The second way out, and the plain one: the panel's `Odhlásit se` opens a
            confirmation first. This one posts, because it is beside the identity it
            signs out of — which is how `9i` draws the card.
          */}
          <form action={routes.auth.signOut.href()} method="post" mix={signOutStyle}>
            <CsrfField />
            <button mix={ghostButton} type="submit">
              Odhlásit
            </button>
          </form>
        </div>

        <div mix={preferencesStyle}>
          <ThemeSwitch />
        </div>

        {/*
          Between the preferences and the signature, which is where `9i` puts it — the
          drawing has no signature block on this screen, so this one goes where the drawing
          does put it rather than behind a block the drawing cannot see.

          Visible even with a single sign-in. A block that appears only when there is
          something to deal with cannot be found by somebody looking for it.
        */}
        <div mix={signInsBlockStyle}>
          <Fieldset legend="Přihlášení">
            {/*
              *Od poslední aktivity*, matching the words under every row: the sentence names the
              figure the row prints, so the expiry can be worked out from what is on screen.
              The window slides — see the note on `expires_at` in the store — and `9i` fixes the
              wording rather than the mechanism, because nobody should be signed out over a
              half-written invoice.
            */}
            <p mix={noteStyle}>
              Kde je účet právě přihlášený. Přihlášení vydrží 12 hodin od poslední aktivity — co
              vypršelo, zmizí ze seznamu samo.
            </p>
            <div mix={signInListStyle}>
              {signIns.map((signIn) => (
                <div key={signIn.id} mix={signInRowStyle}>
                  <span mix={textStyle}>
                    {signIn.device}
                    <span mix={lastSeenStyle}>naposledy aktivní {signIn.lastSeen}</span>
                  </span>
                  {signIn.current ? (
                    <span mix={currentTagStyle}>toto zařízení</span>
                  ) : (
                    <form
                      action={routes.settings.revokeSession.href()}
                      method="post"
                      mix={signOutStyle}
                      data-rmx-reset-scroll="false"
                    >
                      <CsrfField />
                      {/* In the body rather than in the address — see `routes.ts`. */}
                      <input name="session" type="hidden" value={signIn.id} />
                      <button mix={endSignInStyle} type="submit">
                        Ukončit
                      </button>
                    </form>
                  )}
                </div>
              ))}
            </div>
            {/*
              From two upwards, because with one foreign sign-in it would do exactly what the
              word in that row does, only with a dialog in front of it.
            */}
            {others < 2 ? null : (
              <div mix={endOthersStyle}>
                <a data-ask href={routes.settings.askRevokeOtherSessions.href()} mix={ghostButton}>
                  Ukončit ostatní přihlášení
                </a>
              </div>
            )}
          </Fieldset>
        </div>

        {/*
          Both halves of the signature: the picture and the word that stands in front of the
          name. `9i` holds them in one block because they are one strip of two fields — the
          only two things this card puts on somebody else's paper.

          Two forms inside the block rather than one around it: an upload that fails must
          not disturb the choice beside it, and choosing must never risk rewriting an image.
          A form around the fieldset would put one inside the other, which is not a document.
        */}
        <div mix={signatureBlockStyle}>
          <Fieldset legend="Podpis">
            <form
              action={routes.settings.signature.href()}
              enctype="multipart/form-data"
              method="post"
              data-rmx-reset-scroll="false"
            >
              <CsrfField />
              {/* The area, its buttons and the sentence under them are one island, because
                  all three change together the moment a file is chosen: `9i` draws a state
                  the server never sees. */}
              <SignatureUploadIsland
                serverError={signatureError}
                storedSrc={
                  signature === null
                    ? null
                    : routes.settings.signatureImage.href({ key: signature.key })
                }
              />
              {/*
                The floor under the island, and the only place it may stand: `9i` draws no
                button beside an empty area, so a browser that runs the script must not have
                one in the document — hidden or otherwise. Inside `<noscript>` it exists for
                exactly the browser that cannot submit the picked file any other way.
              */}
              <noscript>
                <div mix={noScriptStyle}>
                  <button mix={secondaryButton} name="intent" type="submit" value="upload">
                    Nahrát
                  </button>
                </div>
              </noscript>
            </form>
            {/*
              Last in the block, because the order here is the order on the paper: the
              picture above, the word with the name under it. The specimen below the segment
              is the only place the choice can be checked — the strip prints on no draft.
            */}
            <div mix={issuerLabelStyle}>
              <PreferenceSwitch
                current={issuerLabel}
                holds="na dokladu"
                label="Na dokladu se podepisujete jako"
                options={ISSUER_LABEL_OPTIONS}
                preference="issuer-label"
                previewName={editor.displayName}
              />
            </div>
          </Fieldset>
        </div>
      </Layout>
    )
  }
}
