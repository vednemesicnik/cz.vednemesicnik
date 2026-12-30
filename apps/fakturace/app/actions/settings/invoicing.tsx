import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { SettingsFormErrors, SettingsFormValues } from '../../domain/public/settings-form.ts'
import { routes } from '../../routes.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import { Field, gridStyle, stackStyle } from '../../ui/field.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { PreferenceSwitch } from '../../ui/preference-switch/component.tsx'
import { primaryButton } from '../../ui/public/button.ts'
import type { PreferenceOption } from '../../ui/public/preference-island.tsx'
import { sectionColumnStyle } from './section-column.ts'

/**
 * Fakturace — what the document says about being paid.
 *
 * ## Why QR platba stands below the button
 *
 * `9a` arranges the screen so that nothing about saving has to be explained in words:
 * **what is above the button, the button saves; what is below it does not wait for it.** So
 * the switch stands outside the `<form>`, separated by space, and applies on the click
 * through `preference` — nobody has to read the rule, because the order is the rule.
 *
 * It stays an organisation preference rather than an editor's one: the QR code is printed on
 * a document, so which person asked for it is not a thing the invoice could honour.
 *
 * One flat list of fields and no `Fieldset`: a section screen has one heading, its own, and a
 * legend beneath it would name the screen twice.
 */

const FORM_ID = 'settings-invoicing-form'

/* The gap that does the arguing, and space rather than a rule: `9a` separates the switch by
   distance, which reads as "not part of that" without drawing a line that would read as
   "the next section". Wider than the space between two fields, because what it separates is
   not two fields but two ways of being saved. */
const switchStyle = css({
  marginTop: '46px',
  maxWidth: '400px',
})

const QR_OPTIONS: PreferenceOption[] = [
  { label: 'Ano', value: 'yes' },
  { label: 'Ne', value: 'no' },
]

export type InvoicingPageProps = {
  editor?: LayoutEditor
  errors: SettingsFormErrors
  orgName: string
  values: SettingsFormValues
}

export function InvoicingPage(handle: Handle<InvoicingPageProps>) {
  return () => {
    let { editor, errors, orgName, values } = handle.props

    return (
      <Layout
        actions={
          <button form={FORM_ID} mix={primaryButton} type="submit">
            Uložit
          </button>
        }
        breadcrumbs={[
          { href: routes.settings.index.href(), label: 'Nastavení' },
          { label: 'Fakturace' },
        ]}
        editor={editor}
        heading="Fakturace"
        orgName={orgName}
        section="settings"
        subtitle="Platební údaje na faktuře."
        title="Fakturace"
      >
        <form
          action={routes.settings.saveInvoicing.href()}
          id={FORM_ID}
          method="post"
          mix={sectionColumnStyle}
          data-rmx-reset-scroll="false"
        >
          <CsrfField />
          <div mix={stackStyle}>
            <div mix={gridStyle}>
              <Field
                label="Číslo účtu"
                name="supplier.accountNumber"
                numeric
                value={values.supplier.accountNumber}
              />
              <Field
                error={errors.invoice.dueDays}
                label="Splatnost (dní)"
                min="1"
                name="invoice.dueDays"
                numeric
                step="1"
                type="number"
                value={values.invoice.dueDays}
              />
            </div>
            <Field
              error={errors.supplier.iban}
              hint="Z IBANu se staví QR kód tištěný na faktuře."
              label="IBAN"
              name="supplier.iban"
              numeric
              required
              value={values.supplier.iban}
            />
            <Field
              label="Text v patičce faktury"
              name="invoice.footer"
              value={values.invoice.footer}
            />
          </div>
        </form>

        <div mix={switchStyle}>
          <PreferenceSwitch
            action={routes.settings.preference.href()}
            current={values.invoice.qrOnInvoice}
            label="QR platba na faktuře"
            options={QR_OPTIONS}
            preference="qr"
            subject="QR platbu"
          />
        </div>
      </Layout>
    )
  }
}
