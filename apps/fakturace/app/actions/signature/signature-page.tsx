import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { AccessAccountWho } from '@vednemesicnik/ui/public/access-account-who/component.tsx'
import { AccessList } from '@vednemesicnik/ui/public/access-list/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { DetailRowActions } from '@vednemesicnik/ui/public/detail-row-actions/component.tsx'
import { DetailRowLabel } from '@vednemesicnik/ui/public/detail-row-label/component.tsx'
import { DetailRowValue } from '@vednemesicnik/ui/public/detail-row-value/component.tsx'
import { DetailRow } from '@vednemesicnik/ui/public/detail-row/component.tsx'
import { DetailRows } from '@vednemesicnik/ui/public/detail-rows/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { SettingsAction } from '@vednemesicnik/ui/public/settings-action/component.tsx'
import { Settings } from '@vednemesicnik/ui/public/settings/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { IssuerLabel, SignatureImage } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { IssuerLabelDialog } from './issuer-label-dialog.tsx'
import { SignatureUploadIsland } from './public/signature-upload-island.tsx'

const uploadStyle = css({ display: 'flex', flexDirection: 'column', gap: '12px' })

export type SignaturePageProps = {
  editor: LayoutEditor
  /** The choice of the word before the name stands over the page. */
  isAskingLabel?: boolean
  issuerLabel: IssuerLabel
  signature: SignatureImage | null
  /** Why the last upload was refused. */
  uploadError?: string
}

/**
 * _Váš podpis_ (`9i`): the picture and the word that a person puts on the documents they issue. It
 * has no way back to Settings, which are the association's.
 */
export function SignaturePage(handle: Handle<SignaturePageProps>) {
  return () => {
    let { editor, isAskingLabel = false, issuerLabel, signature, uploadError } = handle.props
    let title = tied`Váš podpis`

    return (
      <Layout
        dialog={
          isAskingLabel ? (
            <IssuerLabelDialog current={issuerLabel} name={editor.displayName} />
          ) : undefined
        }
        editor={editor}
        hasOwnHead
        section="signature"
        title={title}
      >
        <Settings>
          <PageTitle>{title}</PageTitle>
          <AccessList>
            <AccessRow>
              <AccessAccountWho email={editor.email} isSelf={false} name={editor.displayName} />
            </AccessRow>
          </AccessList>
          <form
            action={routes.signature.save.href()}
            data-rmx-reset-scroll="false"
            encType="multipart/form-data"
            method="post"
            mix={uploadStyle}
          >
            <CsrfField />
            <SignatureUploadIsland
              serverError={uploadError}
              stored={{
                src:
                  signature === null ? null : routes.signature.image.href({ key: signature.key }),
              }}
            />
            {/* `9i` draws no button beside an empty area, so only a browser that runs no script,
                and has no other way to send the file, is given one. */}
            <noscript>
              <Button name="intent" size="sm" type="submit" value="upload">
                Nahrát
              </Button>
            </noscript>
          </form>
          <DetailRows>
            <DetailRow>
              <DetailRowLabel>{tied`Na dokladu se podepisujete jako`}</DetailRowLabel>
              <DetailRowValue>
                <span>
                  {issuerLabel}: <strong>{editor.displayName}</strong>
                </span>
              </DetailRowValue>
              <DetailRowActions>
                <SettingsAction
                  href={routes.signature.askIssuerLabel.href()}
                  thing={tied`jak se na dokladu podepisujete`}
                  variant="ghost"
                >
                  Změnit
                </SettingsAction>
              </DetailRowActions>
            </DetailRow>
          </DetailRows>
        </Settings>
      </Layout>
    )
  }
}
