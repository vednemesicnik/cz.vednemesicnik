import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import {
  FieldInput,
  type FieldInputProps,
} from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldSelect } from '@vednemesicnik/ui/public/field-select/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle, type RemixNode } from 'remix/component'

import type { CustomerFormErrors, CustomerFormValues } from '../../domain/customer-form.ts'
import {
  type Customer,
  type CustomerDelivery,
  type CustomerPayment,
  deliveryLabel,
  paymentLabel,
} from '../../domain/customer.ts'
import { roundingLabel, type Rounding } from '../../domain/public/money.ts'
import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import type { RecurrenceImpact } from './recurrence-impact.ts'

const DELIVERIES: CustomerDelivery[] = ['email', 'post', 'in-person']
const PAYMENTS: CustomerPayment[] = ['bank', 'cash', 'card']
const ROUNDINGS: Rounding[] = ['none', 'crowns', 'tenths']

const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '28px' })

const fieldsStyle = css({ display: 'flex', flexDirection: 'column', gap: '20px' })

/* A short value beside another, one under the other where they do not fit. */
const pairStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: '20px 16px',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
})

/* A postcode has five digits, the town takes the rest. */
const townStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: '16px',
  gridTemplateColumns: '7rem minmax(0, 1fr)',
})

const noteStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  margin: 0,
})

const actionsStyle = css({ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '8px' })

export type CustomerFormPageProps = {
  /** The customer being edited; without one the form adds a new one. */
  customer?: Customer
  editor: LayoutEditor
  errors: CustomerFormErrors
  /** What the change does to the standing orders, or null when none reads it. */
  impact?: RecurrenceImpact | null
  values: CustomerFormValues
}

/** _Nový odběratel_, and _Upravit údaje_ of one that is there (`1m`). */
export function CustomerFormPage(handle: Handle<CustomerFormPageProps>) {
  return () => {
    let { customer, editor, errors, impact = null, values } = handle.props
    let isNew = customer === undefined
    let title = isNew ? 'Nový odběratel' : 'Upravit údaje'
    let backHref =
      customer === undefined
        ? routes.customers.index.href()
        : routes.customers.details.href({ id: customer.id })
    let action =
      customer === undefined
        ? routes.customers.create.href()
        : routes.customers.update.href({ id: customer.id })
    let focused = FIELD_ORDER.find((name) => errors[name] !== undefined)
    let field = (name: keyof CustomerFormValues) => ({
      error: errors[name],
      isFocused: name === focused,
      name,
      value: values[name],
    })

    return (
      <Layout editor={editor} hasOwnHead section="customers" title={title}>
        <div mix={columnStyle}>
          <div mix={headStyle}>
            <ParentLink href={backHref}>{customer?.name ?? 'Odběratelé'}</ParentLink>
            <PageTitle>{title}</PageTitle>
            {isNew ? (
              <PageLead>{tied`Vyplňte název nebo jméno odběratele a jeho e-mail. Ostatní údaje můžete doplnit později.`}</PageLead>
            ) : null}
          </div>
          {/* The runtime updates the page in place and would leave what another customer's form
              holds, which the browser's Back came from, in the fields of this one. Another key is
              another form. */}
          <form
            action={action}
            data-rmx-document
            data-rmx-key={customer?.id ?? 'new'}
            method="post"
            mix={formStyle}
            noValidate
          >
            <CsrfField />
            <RequiredLegend />
            <FormSection title="Identifikace">
              <TextField {...field('name')} isRequired label="Název nebo jméno" />
              <div mix={pairStyle}>
                <TextField
                  {...field('identificationNumber')}
                  inputMode="numeric"
                  isOptional
                  label="IČO"
                />
                <TextField {...field('taxNumber')} isOptional label="DIČ" />
              </div>
              <TextField {...field('street')} label="Ulice a číslo" />
              <div mix={townStyle}>
                <TextField {...field('zip')} inputMode="numeric" label="PSČ" />
                <TextField {...field('city')} label="Obec" />
              </div>
              <p mix={noteStyle}>
                {tied`Odběratele můžete uložit i bez adresy. K vystavení faktury potřebujete úplnou adresu.`}
              </p>
              <TextField {...field('founder')} isOptional label="Zřizovatel" />
            </FormSection>
            <FormSection title="Doručování faktur">
              <TextField {...field('email')} isRequired label="E-mail pro faktury" type="email" />
              <TextField
                {...field('ccEmail')}
                hint={tied`Na tuto adresu přijde kopie každé faktury odeslané e-mailem.`}
                isOptional
                label="Kopie na"
                type="email"
              />
              <ChoiceField
                label="Způsob doručení"
                name="delivery"
                options={DELIVERIES.map((value) => ({ label: deliveryLabel(value), value }))}
                value={values.delivery}
              />
              <div mix={pairStyle}>
                <TextField {...field('contactName')} isOptional label="Kontaktní osoba" />
                <TextField {...field('phone')} isOptional label="Telefon" type="tel" />
              </div>
            </FormSection>
            <FormSection title="Výchozí hodnoty faktur">
              <div mix={pairStyle}>
                <TextField
                  {...field('dueDays')}
                  hint={tied`Pokud počet dní nezadáte, použije se splatnost z Nastavení.`}
                  inputMode="numeric"
                  isOptional
                  label="Splatnost ve dnech"
                />
                <ChoiceField
                  label="Způsob platby"
                  name="payment"
                  options={PAYMENTS.map((value) => ({ label: paymentLabel(value), value }))}
                  value={values.payment}
                />
              </div>
              <ChoiceField
                hint={tied`Při zaokrouhlení se rozdíl na faktuře zobrazí na samostatném řádku.`}
                label="Zaokrouhlení"
                name="rounding"
                options={ROUNDINGS.map((value) => ({ label: roundingLabel(value), value }))}
                value={values.rounding}
              />
              {isNew ? null : (
                <p mix={noteStyle}>
                  {tied`Změny splatnosti, způsobu platby a zaokrouhlení se použijí jen u nově založených faktur. Stávající koncepty ani vystavené faktury se nezmění.`}
                </p>
              )}
            </FormSection>
            <FormSection title="Interní údaje">
              <Field hint={tied`Na faktuře se tato poznámka neobjeví.`} isOptional>
                <FieldLabel>Poznámka</FieldLabel>
                <FieldTextarea name="note" rows={4} value={values.note} />
              </Field>
            </FormSection>
            {impact === null ? null : (
              <Callout tone="info">
                <CalloutTitle>{impact.title}</CalloutTitle>
                {impact.text}
              </Callout>
            )}
            <div mix={actionsStyle}>
              <PendingSubmit
                label={isNew ? 'Přidat odběratele' : 'Uložit údaje'}
                pendingLabel={isNew ? 'Přidává se…' : 'Ukládají se…'}
                size="md"
              />
              <ButtonLink href={backHref} tone="neutral" variant="ghost">
                Zpět
              </ButtonLink>
            </div>
          </form>
        </div>
      </Layout>
    )
  }
}

/** The fields a check may refuse, as they stand on the page: focus goes to the first of them. */
const FIELD_ORDER: (keyof CustomerFormValues)[] = [
  'name',
  'identificationNumber',
  'email',
  'ccEmail',
  'dueDays',
]

function FormSection(handle: Handle<{ children?: RemixNode; title: string }>) {
  return () => (
    <DetailSection>
      <DetailSectionTitle>{handle.props.title}</DetailSectionTitle>
      <div mix={fieldsStyle}>{handle.props.children}</div>
    </DetailSection>
  )
}

type TextFieldProps = {
  error: string | undefined
  hint?: string
  inputMode?: FieldInputProps['inputMode']
  isFocused: boolean
  isOptional?: boolean
  isRequired?: boolean
  label: string
  name: keyof CustomerFormValues
  type?: FieldInputProps['type']
  value: string
}

function TextField(handle: Handle<TextFieldProps>) {
  return () => {
    let { error, hint, inputMode, isFocused, isOptional, isRequired, label, name, type, value } =
      handle.props
    return (
      <Field error={error} hint={hint} isOptional={isOptional} isRequired={isRequired}>
        <FieldLabel>{label}</FieldLabel>
        <FieldInput
          autocomplete="off"
          autofocus={isFocused}
          inputMode={inputMode}
          name={name}
          type={type}
          value={value}
        />
      </Field>
    )
  }
}

type ChoiceFieldProps = {
  hint?: string
  label: string
  name: keyof CustomerFormValues
  options: { label: string; value: string }[]
  value: string
}

function ChoiceField(handle: Handle<ChoiceFieldProps>) {
  return () => {
    let { hint, label, name, options, value: chosen } = handle.props
    return (
      <Field hint={hint}>
        <FieldLabel>{label}</FieldLabel>
        <FieldSelect name={name}>
          {options.map((option) => (
            <option key={option.value} selected={option.value === chosen} value={option.value}>
              {option.label}
            </option>
          ))}
        </FieldSelect>
      </Field>
    )
  }
}
