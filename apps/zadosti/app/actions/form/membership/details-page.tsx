import {
  ASSOCIATION_ID,
  ASSOCIATION_NAME,
} from '@vednemesicnik/server-kit/mail/house-ending.server.ts'
import { personalDataMailbox } from '@vednemesicnik/server-kit/mailboxes.ts'
import type { Handle } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { FormStampFields } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { replacedByNoAnswerStyle } from '@vednemesicnik/ui/public/no-answer-callout/component.tsx'
import { NoAnswerMessage } from '@vednemesicnik/ui/public/no-answer-message/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { MembershipFormErrors, MembershipFormValues } from '../../../domain/membership-form.ts'
import { routes } from '../../../routes.ts'
import { Document } from '../../document.tsx'
import { formStyle, headStyle, noticesStyle, noticeStyle } from '../form-layout.ts'
import { type FormRefusal, refusalText } from '../form-refusal.ts'
import { MAGAZINE_URL } from '../magazine.ts'
import { RequestFrame } from '../request-frame.tsx'
import { DetailsFields } from './details-fields.tsx'

export type DetailsPageProps = {
  /** The association's domain, without the `@`. */
  domain: string
  /** The instant the form was drawn, signed: the honeypot's time. */
  drawnAt: string
  errors: MembershipFormErrors
  /** The form's one-time key: sent again, it leads to the request its first send created (`10g`). */
  formKey: string
  /** The browser came back to an application that is no longer there (`10v`). */
  isDraftGone: boolean
  refusal: FormRefusal | null
  /** What the form shows filled in: the values sent back, or the unverified request's. */
  values: MembershipFormValues | null
}

const STATUTES_URL = `${MAGAZINE_URL}/organization/membership/statutes.pdf`

/** `10q`, `10r`: the details of an application for membership, the first of its steps. */
export function DetailsPage(handle: Handle<DetailsPageProps>) {
  return () => {
    let { domain, drawnAt, errors, formKey, isDraftGone, refusal, values } = handle.props

    return (
      <Document isUnlisted title={tied`Přihláška do spolku`}>
        <RequestFrame>
          <div mix={headStyle}>
            <PageTitle>{tied`Přihláška do spolku`}</PageTitle>
            {isDraftGone ? (
              <Callout tone="warning">
                <CalloutTitle>{tied`Zkuste původní prohlížeč`}</CalloutTitle>
                {tied`V tomto prohlížeči není rozepsaná přihláška k dispozici. Vraťte se na zařízení a do prohlížeče, kde jste ji začali vyplňovat. Pokud ji nenajdete ani tam, vyplňte ji znovu.`}
              </Callout>
            ) : null}
            <PageLead>
              {tied`Vyplňte údaje a ověřte e-mail kódem. Pak prohlášení vytiskněte, podepište a nahrajte jako sken nebo fotku.`}
            </PageLead>
            <PageLead>
              {tied`Od ověření e-mailu máte na odeslání přihlášky 30 dní. Dokončit ji můžete jen v tomto prohlížeči na tomto zařízení. Prohlášení můžete vytisknout i jinde.`}
            </PageLead>
          </div>
          <form
            action={routes.form.membership.create.href()}
            method="post"
            mix={formStyle}
            noValidate
          >
            <input name="formKey" type="hidden" value={formKey} />
            <FormStampFields drawnAt={drawnAt} />
            <RequiredLegend />
            <DetailsFields
              emailHint={tied`E-mail ověříte kódem.`}
              errors={errors}
              values={values}
            />
            <div mix={noticesStyle}>
              <p mix={noticeStyle}>
                {tied`Po ověření e-mailu podepíšete prohlášení. Podpisem potvrdíte, že splňujete podmínky členství, znáte `}
                <Link href={STATUTES_URL} rel="noopener" target="_blank">
                  {tied`stanovy spolku`}
                  <NewTabMark />
                </Link>
                {tied` a souhlasíte s nimi.`}
              </p>
              <p mix={noticeStyle}>
                {tied`Vaše údaje zpracovává spolek ${ASSOCIATION_NAME}, IČO ${ASSOCIATION_ID}. Dokud přihlášku neodešlete, spolek ji neuvidí. Bez ověření e-mailu se rozepsaná přihláška smaže po 24 hodinách. Po ověření se smaže za 30 dní, pokud ji do té doby neodešlete. Po ověření ji můžete smazat i sami.`}
              </p>
              <p mix={noticeStyle}>
                {tied`S dotazy ke zpracování údajů pište na `}
                <EmailAddress email={personalDataMailbox(domain)} />.
              </p>
            </div>
            <NoAnswerMessage
              messages={[
                {
                  action: routes.form.membership.create.href(),
                  text: tied`Stiskněte znovu Pokračovat. Stránku neobnovujte. Pokud už kód odešel, dalším stisknutím se nový neodešle.`,
                },
              ]}
            />
            {refusal === null ? null : (
              <div mix={replacedByNoAnswerStyle}>
                <Callout tone="error">{refusalText(refusal)}</Callout>
              </div>
            )}
            <PendingSubmit
              label="Pokračovat"
              pendingLabel={tied`Odesílá se kód…`}
              size="full-width"
            />
          </form>
        </RequestFrame>
      </Document>
    )
  }
}
