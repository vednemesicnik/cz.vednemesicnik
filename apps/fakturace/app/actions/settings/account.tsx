import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { IssuerLabel, SignatureImage } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import { Fieldset } from '../../ui/field.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { PreferenceSwitch } from '../../ui/preference-switch/component.tsx'
import { ghostButton, secondaryButton } from '../../ui/public/button.ts'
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

const signatureBlockStyle = css({ marginTop: '46px' })

const noScriptStyle = css({ marginTop: '9px' })

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part !== '')
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('')
}

export type AccountPageProps = {
  /** Never optional here: `requireEditor()` guarantees one, and this screen is about them. */
  editor: LayoutEditor
  /** The account's own choice, read from its row — unlike the theme, which is a cookie. */
  issuerLabel: IssuerLabel
  orgName: string
  signature: SignatureImage | null
  signatureError?: string
}

export function AccountPage(handle: Handle<AccountPageProps>) {
  return () => {
    let { editor, issuerLabel, orgName, signature, signatureError } = handle.props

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
