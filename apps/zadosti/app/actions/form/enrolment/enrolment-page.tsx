import type { Handle } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FormStampFields } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'
import { replacedByNoAnswerStyle } from '@vednemesicnik/ui/public/no-answer-callout/component.tsx'
import { NoAnswerMessage } from '@vednemesicnik/ui/public/no-answer-message/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { EnrolmentFormErrors, EnrolmentFormValues } from '../../../domain/enrolment-form.ts'
import { personalDataMailbox } from '../../../domain/mailboxes.ts'
import { routes } from '../../../routes.ts'
import { Document } from '../../document.tsx'
import { formStyle, headStyle, namesStyle, noticesStyle, noticeStyle } from '../form-layout.ts'
import { type FormRefusal, refusalText } from '../form-refusal.ts'
import { RequestFrame } from '../request-frame.tsx'
import { enrolmentProblemText } from './problem-text.ts'

export type EnrolmentPageProps = {
  /** The association's domain, without the `@`. */
  domain: string
  /** The instant the form was drawn, signed: the honeypot's time. */
  drawnAt: string
  errors: EnrolmentFormErrors
  /** The form's one-time key: sent again, it leads to the request its first send created (`10g`). */
  formKey: string
  refusal: FormRefusal | null
  /** What the form shows filled in: the values sent back, or the unverified request's. */
  values: EnrolmentFormValues | null
}

/* The page's order, in which the first field in error takes the focus (`10o`). */
const FIELDS = ['firstName', 'lastName', 'email', 'phone', 'interest'] as const

/**
 * `10n`, `10o`: the form somebody asks to join the newsroom with. No field has a `maxlength`: a
 * text over a limit comes back whole with what to mend, and the browser cuts nothing.
 */
export function EnrolmentPage(handle: Handle<EnrolmentPageProps>) {
  return () => {
    let { domain, drawnAt, errors, formKey, refusal, values } = handle.props
    let firstInError = FIELDS.find((name) => errors[name] !== undefined)

    function field(
      name: 'email' | 'firstName' | 'lastName' | 'phone',
      attributes: {
        autocomplete: 'email' | 'family-name' | 'given-name' | 'tel'
        hint?: string
        label: string
        type: 'email' | 'tel' | 'text'
      },
    ) {
      return (
        <Field
          error={enrolmentProblemText(errors, name)}
          hint={attributes.hint}
          isErrorReplacedByNoAnswer
          isRequired
        >
          <FieldLabel>{attributes.label}</FieldLabel>
          <FieldInput
            autocomplete={attributes.autocomplete}
            autofocus={name === firstInError ? true : undefined}
            defaultValue={values?.[name] ?? ''}
            name={name}
            type={attributes.type}
          />
        </Field>
      )
    }

    return (
      <Document isUnlisted title="Přidejte se k redakci">
        <RequestFrame>
          <div mix={headStyle}>
            <PageTitle>{tied`Přidejte se k redakci`}</PageTitle>
            <PageLead>
              {tied`Chcete dělat časopis? Vyplňte přihlášku. O přijetí do redakce rozhodne šéfredakce.`}
            </PageLead>
          </div>
          <form
            action={routes.form.enrolment.create.href()}
            method="post"
            mix={formStyle}
            noValidate
          >
            <input name="formKey" type="hidden" value={formKey} />
            <FormStampFields drawnAt={drawnAt} />
            <RequiredLegend />
            <div mix={namesStyle}>
              {field('firstName', { autocomplete: 'given-name', label: 'Jméno', type: 'text' })}
              {field('lastName', { autocomplete: 'family-name', label: 'Příjmení', type: 'text' })}
            </div>
            {field('email', {
              autocomplete: 'email',
              hint: tied`Na tuto adresu se odešle kód i výsledek přihlášky.`,
              label: 'Kontaktní e-mail',
              type: 'email',
            })}
            {field('phone', {
              autocomplete: 'tel',
              hint: tied`Telefon potřebuje šéfredakce, aby se s vámi mohla spojit. Zahraniční číslo napište s mezinárodní předvolbou.`,
              label: 'Telefon',
              type: 'tel',
            })}
            <Field
              error={enrolmentProblemText(errors, 'interest')}
              hint={tied`Třeba psaní, focení nebo korekturám.`}
              isErrorReplacedByNoAnswer
              isOptional
            >
              <FieldLabel>{tied`Čemu byste se chtěli věnovat?`}</FieldLabel>
              <FieldTextarea
                autofocus={firstInError === 'interest' ? true : undefined}
                defaultValue={values?.interest ?? ''}
                name="interest"
                rows={3}
              />
            </Field>
            <div mix={noticesStyle}>
              <p mix={noticeStyle}>
                {tied`Odesláním přihlášky potvrzujete, že vám je alespoň 15 let.`}
              </p>
              <p mix={noticeStyle}>
                {tied`Spolek Vedneměsíčník, z. s., údaje použije ke spojení s vámi a k rozhodnutí o přijetí. Po ověření kontaktního e-mailu uvidí přihlášku v aplikaci jen šéfredakce. Když šéfredakce klepne na odkaz pro WhatsApp u vašeho telefonního čísla, dostane číslo i tato služba.`}
              </p>
              <p mix={noticeStyle}>
                {tied`Po přijetí bude v soupisce redakce vaše jméno, vaše role a případně i kontaktní e-mail. Telefon se do ní nezapisuje. Pokud už v soupisce jste, jméno se nezmění. Jméno ze soupisky se zveřejní na webu. Záznam zůstane v soupisce i po odchodu, dokud nepožádáte o smazání.`}
              </p>
              <p mix={noticeStyle}>
                {tied`Neověřená přihláška se smaže po 24 hodinách. Ověřená zůstane v aplikaci do rozhodnutí a dalších 6 měsíců. V zálohách zůstanou údaje z přihlášky ještě nejvýš 5 dní.`}
              </p>
              <p mix={noticeStyle}>
                {tied`S dotazy ke zpracování údajů i žádostmi o smazání pište na `}
                <EmailAddress email={personalDataMailbox(domain)} />.
              </p>
            </div>
            <NoAnswerMessage
              messages={[
                {
                  action: routes.form.enrolment.create.href(),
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
