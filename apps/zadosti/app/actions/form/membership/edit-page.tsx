import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { replacedByNoAnswerStyle } from '@vednemesicnik/ui/public/no-answer-callout/component.tsx'
import { NoAnswerMessage } from '@vednemesicnik/ui/public/no-answer-message/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import {
  PENDING_LOCK_MARK,
  pendingLockStyle,
  PendingSubmit,
} from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { PageToasts } from '@vednemesicnik/ui/page-toasts/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { MembershipFormErrors, MembershipFormValues } from '../../../domain/membership-form.ts'
import { routes } from '../../../routes.ts'
import { TALLEST_TOAST } from '../../../ui/tallest-toast.ts'
import { Document } from '../../document.tsx'
import { formStyle, noticeStyle } from '../form-layout.ts'
import { type FormRefusal, refusalText } from '../form-refusal.ts'
import { RequestFrame } from '../request-frame.tsx'
import { DetailsFields } from './details-fields.tsx'

export type EditPageProps = {
  errors: MembershipFormErrors
  /** The form's one-time key, for a changed address, which starts a new request (`10g`). */
  formKey: string
  refusal: FormRefusal | null
  values: MembershipFormValues
}

const backStyle = css({ alignSelf: 'center', fontSize: '14px', padding: '8px 0' })

/**
 * `10v`: the details of an application whose address is proved, corrected before it is signed. The
 * same address keeps the proof; another one gets a code of its own.
 */
export function EditPage(handle: Handle<EditPageProps>) {
  return () => {
    let { errors, formKey, refusal, values } = handle.props

    return (
      <Document isUnlisted title={tied`Oprava údajů`}>
        <RequestFrame>
          <PageTitle>{tied`Oprava údajů`}</PageTitle>
          <form
            action={routes.form.membership.correct.href()}
            method="post"
            mix={formStyle}
            noValidate
          >
            <input name="formKey" type="hidden" value={formKey} />
            <RequiredLegend />
            <DetailsFields
              emailHint={tied`Pokud e-mail změníte, aplikace na novou adresu pošle kód.`}
              errors={errors}
              values={values}
            />
            <p mix={noticeStyle}>{tied`Po opravě údajů vytiskněte a podepište nové prohlášení.`}</p>
            <NoAnswerMessage
              messages={[
                {
                  action: routes.form.membership.correct.href(),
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
              pendingLabel={tied`Ukládají se údaje…`}
              size="full-width"
            />
            <Link
              {...PENDING_LOCK_MARK}
              href={routes.form.membership.signature.href()}
              mix={[backStyle, pendingLockStyle]}
            >
              {tied`Zpět bez uložení`}
            </Link>
          </form>
          {/* _Zpět bez uložení_ that did not open; the send is the form's own message. */}
          <PageToasts isSendSaidByPage tallest={TALLEST_TOAST} />
        </RequestFrame>
      </Document>
    )
  }
}
