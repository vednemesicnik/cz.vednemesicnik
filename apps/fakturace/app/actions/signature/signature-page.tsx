import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { IssuerLabel, SignatureImage } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import { Fieldset } from '../../ui/field.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { PreferenceSwitch } from '../../ui/preference-switch/component.tsx'
import { secondaryButton } from '../../ui/public/button.ts'
import { ThemeSwitch } from '../../ui/theme-switch/component.tsx'
import { SignatureUploadIsland } from './public/signature-upload-island.tsx'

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

export type SignaturePageProps = {
  /** Never optional here: `requireEditor()` guarantees one, and this screen is about them. */
  editor: LayoutEditor
  /** The account's own choice, read from its row — unlike the theme, which is a cookie. */
  issuerLabel: IssuerLabel
  orgName: string
  signature: SignatureImage | null
  signatureError?: string
}

/**
 * _Váš podpis_ (`9i`): the picture and the word that a person puts on the documents they issue,
 * and until every app shares one switch of the theme (#1976), that switch.
 *
 * It has no way back to Settings, which are the association's, and no `Uložit`: everything here
 * applies on the click or carries a button of its own.
 */
export function SignaturePage(handle: Handle<SignaturePageProps>) {
  return () => {
    let { editor, issuerLabel, orgName, signature, signatureError } = handle.props

    return (
      <Layout
        editor={editor}
        heading="Váš podpis"
        orgName={orgName}
        section="signature"
        title="Váš podpis"
      >
        <div mix={rowStyle}>
          <span aria-hidden="true" mix={avatarStyle}>
            {initials(editor.displayName)}
          </span>
          <span mix={textStyle}>
            {editor.displayName}
            <span mix={emailStyle}>{editor.email} · přihlášeno přes Google</span>
          </span>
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
              action={routes.signature.save.href()}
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
                stored={{
                  src:
                    signature === null ? null : routes.signature.image.href({ key: signature.key }),
                }}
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
                action={routes.signature.preference.href()}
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
