import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { DialogReturn } from '@vednemesicnik/ui/public/dialog-return/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { IconCircleCheck } from '@vednemesicnik/ui/public/icon-circle-check/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { PageToasts } from '@vednemesicnik/ui/page-toasts/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { MembershipFormValues } from '../../../domain/membership-form.ts'
import { routes } from '../../../routes.ts'
import { Fact } from '../../../ui/fact/component.tsx'
import { boxStyle, factsStyle } from '../../../ui/request-detail-style.ts'
import { TALLEST_TOAST } from '../../../ui/tallest-toast.ts'
import { Document } from '../../document.tsx'
import { headStyle } from '../form-layout.ts'
import { RequestFrame } from '../request-frame.tsx'
import { DiscardDialog } from './discard-dialog.tsx'
import { fingerprintOf } from './draft.ts'
import { PrintDeclaration } from './public/print-declaration.tsx'
import { UploadForm, type UploadRefusal } from './upload-form.tsx'

export type SignaturePageProps = {
  details: MembershipFormValues
  /** The question whether to delete the application, over the page (`10x`). */
  dialog?: { hasFailed: boolean }
  /** The association's domain, without the `@`. */
  domain: string
  /** When the application is deleted unless it is sent, `24. 1. 2027 v 9:12`. */
  deletedAt: string
  /** The details were just corrected, so a declaration printed before no longer holds (`10v`). */
  isCorrected: boolean
  /** Whether a guardian signs too. */
  isMinor: boolean
  /** New with every page drawn (`PrintDeclaration`). */
  revision: string
  refusal: UploadRefusal | null
}

const textStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '15px',
  lineHeight: 1.6,
  margin: 0,
  textWrap: 'pretty',
})

const boxFootStyle = css({ display: 'flex', justifyContent: 'flex-end', padding: '0 12px 12px' })

const provenStyle = css({ color: 'var(--text-secondary)', display: 'block', fontSize: '13px' })
const checkStyle = css({
  color: 'var(--text-success)',
  marginInlineEnd: '4px',
  verticalAlign: '-3px',
})

/* `.acts` of `10-Zadost-spolek.dc.html`: the button and the link beside it, one under the other on a
   phone. */
const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: '15px',
  gap: '12px 20px',
  [PHONE]: { alignItems: 'stretch', flexDirection: 'column', textAlign: 'center' },
})

const sheetLinkStyle = css({ [PHONE]: { padding: '8px 0' } })

/**
 * `10t`: the declaration to check, print and sign, and the signed one to upload, which sends the
 * application. It waits here for 30 days, for the browser it was filled in with alone.
 */
export function SignaturePage(handle: Handle<SignaturePageProps>) {
  return () => {
    let { deletedAt, details, dialog, domain, isCorrected, isMinor, refusal, revision } =
      handle.props
    let { membership } = routes.form
    let title = tied`Podpis a odeslání přihlášky`

    return (
      <Document isUnlisted title={title}>
        <RequestFrame isInert={dialog !== undefined}>
          <div mix={headStyle}>
            <PageTitle>{title}</PageTitle>
            {isCorrected ? (
              <Callout tone="warning">
                <CalloutTitle>{tied`Vytiskněte a podepište nové prohlášení`}</CalloutTitle>
                {tied`Na původním výtisku jsou ještě staré údaje.`}
              </Callout>
            ) : null}
            <PageLead>
              {tied`Vytiskněte prohlášení, podepište ho a nahrajte sken nebo fotku. Pak přihlášku odešlete.`}
            </PageLead>
            <PageLead>
              {tied`K přihlášce se můžete vrátit jen v tomto prohlížeči na tomto zařízení. Pokud ji neodešlete, smaže se ${deletedAt}.`}
            </PageLead>
            <PageLead>
              {tied`Na sdíleném zařízení může vaše údaje vidět někdo další. Pokud tu přihlášku nedokončíte, můžete `}
              <Link href={membership.askDiscard.href()}>{tied`rozepsanou přihlášku smazat`}</Link>.
            </PageLead>
          </div>

          <DetailSection>
            <DetailSectionTitle>{tied`Zkontrolujte údaje v prohlášení`}</DetailSectionTitle>
            <div mix={boxStyle}>
              <dl mix={factsStyle}>
                <Fact label={tied`Jméno a příjmení`}>
                  {details.firstName} {details.lastName}
                </Fact>
                <Fact label="Datum narození">{tied`${details.birthDate}`}</Fact>
                <Fact label="Adresa trvalého bydliště">{details.address}</Fact>
                <Fact label="E-mail">
                  <EmailAddress email={details.email} />
                  <span mix={provenStyle}>
                    <IconCircleCheck mix={checkStyle} />
                    ověřený
                  </span>
                </Fact>
                {details.phone === '' ? null : <Fact label="Telefon">{details.phone}</Fact>}
              </dl>
              <div mix={boxFootStyle}>
                <ButtonLink href={membership.edit.href()} size="sm" variant="ghost">
                  Opravit údaje
                </ButtonLink>
              </div>
            </div>
          </DetailSection>

          <DetailSection>
            <DetailSectionTitle>{tied`Vytiskněte a podepište`}</DetailSectionTitle>
            <p mix={textStyle}>
              {tied`Vytiskne se jen prohlášení. V nabídce tisku ho můžete také uložit jako PDF a vytisknout jinde. Podepište ho vlastní rukou.`}
            </p>
            {isMinor ? (
              <Callout tone="warning">
                <CalloutTitle>{tied`Prohlášení musí podepsat i zákonný zástupce`}</CalloutTitle>
                {tied`Pro podpis zákonného zástupce je v prohlášení samostatný řádek.`}
              </Callout>
            ) : null}
            <div mix={actionsStyle}>
              <PrintDeclaration href={membership.declaration.href()} revision={revision} />
              <Link
                href={membership.declaration.href()}
                mix={sheetLinkStyle}
                rel="noopener"
                target="_blank"
              >
                {tied`Zobrazit prohlášení`}
                <NewTabMark />
              </Link>
            </div>
          </DetailSection>

          <DetailSection>
            <DetailSectionTitle>{tied`Nahrajte podepsané prohlášení`}</DetailSectionTitle>
            <UploadForm
              details={fingerprintOf(details)}
              domain={domain}
              isCorrected={isCorrected}
              isUnderDialog={dialog !== undefined}
              refusal={refusal}
            />
          </DetailSection>
          <DialogReturn />
          {/* A page that did not open; the upload is the form's own message. */}
          <PageToasts
            isSendSaidByPage
            isUnderDialog={dialog !== undefined}
            pageHref={membership.signature.href()}
            tallest={TALLEST_TOAST}
          />
        </RequestFrame>
        {dialog === undefined ? null : <DiscardDialog hasFailed={dialog.hasFailed} />}
      </Document>
    )
  }
}
