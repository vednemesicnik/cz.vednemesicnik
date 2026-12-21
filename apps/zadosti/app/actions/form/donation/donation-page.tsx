import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { FormStampFields } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'
import { replacedByNoAnswerStyle } from '@vednemesicnik/ui/public/no-answer-callout/component.tsx'
import { NoAnswerMessage } from '@vednemesicnik/ui/public/no-answer-message/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RadioTile } from '@vednemesicnik/ui/public/radio-tile/component.tsx'
import { RadioTileGroup } from '@vednemesicnik/ui/public/radio-tile-group/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  type DonationFormErrors,
  type DonationFormValues,
  DONOR_TYPES,
  type DonorType,
} from '../../../domain/donation-form.ts'
import { DONOR_TYPE_LABELS } from '../../../domain/donation-words.ts'
import { personalDataMailbox } from '../../../domain/mailboxes.ts'
import { routes } from '../../../routes.ts'
import { Document } from '../../document.tsx'
import { formStyle, headStyle, namesStyle, noticeStyle } from '../form-layout.ts'
import { type FormRefusal, refusalText } from '../form-refusal.ts'
import { RequestFrame } from '../request-frame.tsx'
import { donationProblemText, type ServerCheckedField } from './problem-text.ts'
import { AccountFields } from './public/account-fields.tsx'
import { CompanyNumberField } from './public/company-number-field.tsx'

export type DonationPageProps = {
  /** The association's domain, without the `@`. */
  domain: string
  /** The instant the form was drawn, signed: the honeypot's time. */
  drawnAt: string
  errors: DonationFormErrors
  /** The account whose field takes the focus, after one was added or removed without script. */
  focusedAccount?: number
  /** The form's one-time key: sent again, it leads to the request its first send created (`10g`). */
  formKey: string
  refusal: FormRefusal | null
  /** What the form shows filled in, `null` for an empty one. */
  values: DonationFormValues | null
  /** The years offered, the last one first and chosen. */
  years: readonly number[]
}

/* The page's fields in its order, for the first one in error; hidden ones have no error. */
const FIELDS = [
  'companyName',
  'firstName',
  'lastName',
  'birthDate',
  'companyNumber',
  'street',
  'postalCode',
  'city',
  'email',
  'accounts',
  'message',
] as const satisfies readonly (keyof DonationFormErrors)[]

/* The fields of the donor types they do not belong to are not drawn, by the chosen tile alone, so
   the change needs no script. What was typed there stays for the change back. */
const donorFieldsStyle = css({
  display: 'contents',
  'form:has([name="donorType"][value="person"]:checked) &:not([data-donor~="person"])': {
    display: 'none',
  },
  'form:has([name="donorType"][value="sole_trader"]:checked) &:not([data-donor~="sole_trader"])': {
    display: 'none',
  },
  'form:has([name="donorType"][value="company"]:checked) &:not([data-donor~="company"])': {
    display: 'none',
  },
})

const addressStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: '16px',
  gridTemplateColumns: '110px minmax(0, 1fr)',
})

const noticesStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

/* The form's default button for Enter in a field, which would otherwise press _Odebrat_ or
   _Přidat účet_, the first submit in the form. */
const defaultSubmitStyle = css({ display: 'none' })

/** The fields only some donor types have. */
function DonorFields(handle: Handle<{ children?: RemixNode; types: readonly DonorType[] }>) {
  return () => (
    <div data-donor={handle.props.types.join(' ')} mix={donorFieldsStyle}>
      {handle.props.children}
    </div>
  )
}

/**
 * `10i`–`10l`: the donor's form, from the donation to the donor. The donor type decides the
 * fields under it. The button says _Pokračovat_, because the request is sent only with the code.
 */
export function DonationPage(handle: Handle<DonationPageProps>) {
  return () => {
    let { domain, drawnAt, errors, focusedAccount, formKey, refusal, values, years } = handle.props
    let firstInError = FIELDS.find((name) => errors[name] !== undefined)
    let accounts = values?.accounts ?? ['']
    let chosenYear = values?.year ?? years[0]
    let chosenType = values?.donorType ?? 'person'

    function field(
      name: Exclude<ServerCheckedField, 'message'>,
      attributes: {
        autocomplete:
          | 'address-level2'
          | 'bday'
          | 'email'
          | 'family-name'
          | 'given-name'
          | 'organization'
          | 'postal-code'
          | 'street-address'
        hint?: RemixNode
        inputMode?: 'numeric'
        label: string
        type?: 'email'
      },
    ) {
      return (
        <Field
          error={donationProblemText(errors, name)}
          hint={attributes.hint}
          id={`donation-${name}`}
          isErrorReplacedByNoAnswer
          isRequired
        >
          <FieldLabel>{attributes.label}</FieldLabel>
          <FieldInput
            autocomplete={attributes.autocomplete}
            autofocus={name === firstInError ? true : undefined}
            defaultValue={values?.[name] ?? ''}
            inputMode={attributes.inputMode}
            name={name}
            type={attributes.type ?? 'text'}
          />
        </Field>
      )
    }

    return (
      <Document title={tied`Žádost o potvrzení o daru`}>
        <RequestFrame>
          <div mix={headStyle}>
            <PageTitle>{tied`Žádost o potvrzení o daru`}</PageTitle>
            <PageLead>
              {tied`Pokud jste Vedneměsíčník podpořili darem, můžete tu požádat o potvrzení pro daňové účely.`}
            </PageLead>
          </div>
          <form
            action={routes.form.donation.create.href()}
            method="post"
            mix={formStyle}
            noValidate
          >
            <button aria-hidden="true" mix={defaultSubmitStyle} tabIndex={-1} type="submit" />
            <input name="formKey" type="hidden" value={formKey} />
            <FormStampFields drawnAt={drawnAt} />
            <RequiredLegend />
            <FieldGroup hint={tied`Vyberte rok, za který o potvrzení žádáte.`} isRequired>
              <FieldGroupLegend>Rok daru</FieldGroupLegend>
              <RadioTileGroup style={{ '--vdm-cols': '3' }}>
                {years.map((year) => (
                  <RadioTile
                    checked={year === chosenYear}
                    key={year}
                    name="year"
                    value={String(year)}
                  >
                    {String(year)}
                  </RadioTile>
                ))}
              </RadioTileGroup>
            </FieldGroup>
            <FieldGroup isRequired>
              <FieldGroupLegend>Typ dárce</FieldGroupLegend>
              <RadioTileGroup style={{ '--vdm-cols': '1' }}>
                {DONOR_TYPES.map((type) => (
                  <RadioTile checked={type === chosenType} key={type} name="donorType" value={type}>
                    {DONOR_TYPE_LABELS[type]}
                  </RadioTile>
                ))}
              </RadioTileGroup>
            </FieldGroup>
            <DonorFields types={['company']}>
              {field('companyName', {
                autocomplete: 'organization',
                label: 'Název právnické osoby',
              })}
            </DonorFields>
            <DonorFields types={['person', 'sole_trader']}>
              <div mix={namesStyle}>
                {field('firstName', { autocomplete: 'given-name', label: 'Jméno' })}
                {field('lastName', { autocomplete: 'family-name', label: 'Příjmení' })}
              </div>
            </DonorFields>
            <DonorFields types={['person']}>
              {field('birthDate', {
                autocomplete: 'bday',
                hint: tied`Den, měsíc a rok, například 14. 5. 1990.`,
                label: 'Datum narození',
              })}
            </DonorFields>
            <DonorFields types={['company', 'sole_trader']}>
              <CompanyNumberField
                hasFocus={firstInError === 'companyNumber'}
                problem={errors.companyNumber ?? null}
                value={values?.companyNumber ?? ''}
              />
            </DonorFields>
            {field('street', { autocomplete: 'street-address', label: tied`Ulice a číslo` })}
            <div mix={addressStyle}>
              {field('postalCode', {
                autocomplete: 'postal-code',
                inputMode: 'numeric',
                label: 'PSČ',
              })}
              {field('city', { autocomplete: 'address-level2', label: 'Obec' })}
            </div>
            {field('email', {
              autocomplete: 'email',
              hint: tied`Na tuto adresu se odešle kód i zpráva o vyřízení žádosti.`,
              label: 'Kontaktní e-mail',
              type: 'email',
            })}
            <FieldGroup
              hint={tied`Napište číslo i s kódem banky, například 1234567899/0800. Zahraniční účet napište jako IBAN.`}
              isRequired
            >
              <FieldGroupLegend>{tied`Účty, ze kterých jste dar poslali`}</FieldGroupLegend>
              <AccountFields
                accounts={accounts}
                focused={
                  focusedAccount ??
                  (firstInError === 'accounts' ? Math.min(...errors.accounts!.keys()) : null)
                }
                problems={accounts.map((_, index) => errors.accounts?.get(index) ?? null)}
              />
            </FieldGroup>
            <Field
              error={donationProblemText(errors, 'message')}
              hint={tied`Cokoli, co pomůže dar dohledat.`}
              id="donation-message"
              isErrorReplacedByNoAnswer
              isOptional
            >
              <FieldLabel>Doplňující informace</FieldLabel>
              <FieldTextarea
                autofocus={firstInError === 'message' ? true : undefined}
                defaultValue={values?.message ?? ''}
                name="message"
                rows={3}
              />
            </Field>
            <div mix={noticesStyle}>
              <p mix={noticeStyle}>
                {tied`Spolek Vedneměsíčník, z. s., použije údaje k dohledání daru a vystavení potvrzení. Po ověření kontaktního e-mailu je v aplikaci uvidí jen ti, kdo žádosti o potvrzení o daru vyřizují.`}
              </p>
              <p mix={noticeStyle}>
                {tied`Žádost se smaže při vyřízení, neověřená po 24 hodinách. V zálohách údaje zůstanou ještě nejdéle 5 dní.`}
              </p>
              <p mix={noticeStyle}>
                {tied`S dotazy ke zpracování údajů pište na `}
                <EmailAddress email={personalDataMailbox(domain)} />.
              </p>
            </div>
            <NoAnswerMessage
              messages={[
                {
                  action: routes.form.donation.create.href(),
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
